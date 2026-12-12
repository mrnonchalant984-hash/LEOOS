import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";

const RUNTIMES = new Set(["python", "php", "java", "dotnet", "go", "rust"]);
const PACKAGE_HOSTS = [
  "pypi.org", "files.pythonhosted.org",
  "repo.packagist.org", "packagist.org", "github.com", "codeload.github.com",
  "repo.maven.apache.org", "repo1.maven.org", "plugins.gradle.org", "services.gradle.org",
  "api.nuget.org", "globalcdn.nuget.org",
  "proxy.golang.org", "sum.golang.org", "storage.googleapis.com",
  "index.crates.io", "static.crates.io", "crates.io",
];
const INACTIVITY_TIMEOUT_MS = 60 * 60 * 1000;
const MAX_ARCHIVE_BYTES = 8 * 1024 * 1024;
const decoder = new TextDecoder();

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}
function validProjectId(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function shellQuote(value) {
  return "'" + String(value).replaceAll("'", "'\\''") + "'";
}
function setupCommand(runtime) {
  switch (runtime) {
    case "python":
      return "python3 -m venv .venv && if [ -f requirements.txt ]; then .venv/bin/pip install --disable-pip-version-check --no-cache-dir -r requirements.txt; elif [ -f pyproject.toml ]; then .venv/bin/pip install --disable-pip-version-check --no-cache-dir .; fi && .venv/bin/pip install --disable-pip-version-check --no-cache-dir uvicorn";
    case "php":
      return "composer install --no-interaction --no-scripts --no-plugins && if [ -f artisan ]; then php artisan package:discover --ansi; fi";
    case "java":
      return "if [ -f pom.xml ]; then mvn -B -DskipTests package; elif [ -f gradlew ]; then bash ./gradlew --no-daemon build -x test; else gradle --no-daemon build -x test; fi";
    case "dotnet":
      return "dotnet restore && dotnet build --no-restore";
    case "go":
      return "go mod download && go build -o .braverton-preview .";
    case "rust":
      return "cargo fetch && cargo build --release --offline";
    default:
      throw new Error("Unsupported live preview runtime.");
  }
}
function serverCommand(runtime) {
  switch (runtime) {
    case "python":
      return "if [ -f manage.py ]; then exec .venv/bin/python manage.py runserver 0.0.0.0:8080; elif grep -qi \"^flask\" requirements.txt 2>/dev/null; then MODULE=$( [ -f app.py ] && echo app || echo main ); exec .venv/bin/python -m flask --app \"$MODULE\" run --host 0.0.0.0 --port 8080; elif [ -f app.py ]; then exec .venv/bin/python -m uvicorn app:app --host 0.0.0.0 --port 8080; else exec .venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port 8080; fi";
    case "php":
      return "exec php artisan serve --host=0.0.0.0 --port=8080";
    case "java":
      return "if [ -f pom.xml ]; then JAR=$(find target -maxdepth 1 -type f -name '*.jar' ! -name '*-sources.jar' ! -name '*.original' | head -n 1); else JAR=$(find build/libs -maxdepth 1 -type f -name '*.jar' ! -name '*-sources.jar' ! -name '*.original' | head -n 1); fi; test -n \"$JAR\"; exec java -jar \"$JAR\" --server.port=8080";
    case "dotnet":
      return "exec dotnet run --no-build --urls http://0.0.0.0:8080";
    case "go":
      return "exec ./.braverton-preview";
    case "rust":
      return "exec cargo run --release --offline";
    default:
      throw new Error("Unsupported live preview runtime.");
  }
}
const UNPACK_SCRIPT = String.raw`
import io, os, pathlib, sys, zipfile
raw = sys.stdin.buffer.read()
if len(raw) > 8 * 1024 * 1024:
    raise SystemExit("archive_too_large")
z = zipfile.ZipFile(io.BytesIO(raw))
entries = [item for item in z.infolist() if not item.is_dir()]
if not entries or len(entries) > 250:
    raise SystemExit("invalid_file_count")
total = 0
root = pathlib.Path("/workspace").resolve()
for item in entries:
    name = item.filename.replace("\\\\", "/")
    parts = name.split("/")
    if not name or name.startswith("/") or any(part in ("", ".", "..") for part in parts):
        raise SystemExit("invalid_source_path")
    if any(part.startswith(".") and part not in (".gitignore", ".dockerignore") for part in parts):
        raise SystemExit("hidden_source_path")
    if any(part in ("node_modules", "vendor", "target", "dist", ".next", ".git", ".venv", "venv", "__pycache__", "bin", "obj") for part in parts):
        continue
    if parts[-1] == ".env" or parts[-1].startswith(".env."):
        if parts[-1] != ".env.example":
            continue
    if item.file_size > 1_000_000:
        raise SystemExit("source_file_too_large")
    total += item.file_size
    if total > 8 * 1024 * 1024:
        raise SystemExit("source_total_too_large")
    target = (root / pathlib.PurePosixPath(name)).resolve()
    if root not in target.parents:
        raise SystemExit("source_path_escape")
    target.parent.mkdir(parents=True, exist_ok=True)
    with z.open(item) as src, open(target, "wb") as dst:
        while True:
            chunk = src.read(65536)
            if not chunk: break
            dst.write(chunk)
`;

export class RegistryEgress extends WorkerEntrypoint {
  async fetch(request) {
    const url = new URL(request.url);
    if (!PACKAGE_HOSTS.includes(url.hostname.toLowerCase())) return new Response("Package host is not allowed.", { status: 403 });
    if (!["GET", "HEAD"].includes(request.method)) return new Response("Package registry writes are blocked.", { status: 405 });
    return fetch(request, { redirect: "manual" });
  }
}
export class DenyEgress extends WorkerEntrypoint {
  fetch() { return new Response("Project preview outbound traffic is disabled.", { status: 403 }); }
}

export class ProjectPreview extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.lifecycle = null;
    this.starting = null;
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS));
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/sync" && request.method === "POST") return this.sync(request);
    if (url.pathname === "/status" && request.method === "GET") return this.status();
    if (url.pathname === "/stop" && request.method === "POST") return this.stop();
    if (url.pathname.startsWith("/preview")) return this.proxyPreview(request, url);
    return new Response("Not found", { status: 404 });
  }

  async sync(request) {
    const body = await request.json().catch(() => null);
    if (!body || !RUNTIMES.has(body.runtime) || typeof body.source_key !== "string" ||
        typeof body.preview_token !== "string" || !/^[A-Za-z0-9_-]{32}$/.test(body.preview_token) ||
        !Number.isSafeInteger(body.revision) || body.revision < 1) {
      return json({ error: "Invalid live preview configuration." }, 400);
    }
    const currentRevision = await this.ctx.storage.get("revision");
    if (Number.isInteger(currentRevision) && body.revision < currentRevision) {
      return json({ error: "A newer project revision is already active." }, 409);
    }
    const container = this.ctx.container;
    if (container?.running) await container.destroy("Project preview source updated");
    await Promise.all([
      this.ctx.storage.put("runtime", body.runtime),
      this.ctx.storage.put("revision", body.revision),
      this.ctx.storage.put("source_key", body.source_key),
      this.ctx.storage.put("preview_token", body.preview_token),
      this.ctx.storage.put("project_root", ""),
      this.ctx.storage.put("status", "installing"),
      this.ctx.storage.put("error_code", null),
      this.ctx.storage.put("ready_checks", 0),
      this.ctx.storage.put("snapshot_id", null),
      this.ctx.storage.put("snapshot_image", null),
    ]);
    try {
      await this.startContainer(body.runtime);
      await this.ctx.storage.put("status", "preparing");
      await this.ctx.storage.put("prepare_attempts", 0);
      await this.ctx.storage.setAlarm(Date.now() + 2500);
      return json({ status: "preparing", revision: body.revision }, 202);
    } catch (error) {
      await this.ctx.storage.put("status", "failed");
      await this.ctx.storage.put("error_code", "preview_setup_start_failed");
      return json({ error: error instanceof Error ? error.message : "Preview setup could not start." }, 503);
    }
  }

  async startContainer(runtime, snapshotId = null) {
    if (this.starting) return this.starting;
    this.starting = (async () => {
      const container = this.ctx.container;
      if (!container) throw new Error("Cloudflare Container binding is unavailable.");
      if (container.running) { await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS); return; }
      const entrypoint = ["bash", "-lc", "cp /etc/cloudflare/certs/cloudflare-containers-ca.crt /usr/local/share/ca-certificates/cloudflare-containers-ca.crt 2>/dev/null || true; update-ca-certificates >/dev/null 2>&1 || true; exec sleep infinity"];
      const instance = ["java", "dotnet"].includes(runtime) ? "standard-1" : "basic";
      if (snapshotId) {
        container.start({ containerSnapshot: { id: snapshotId }, entrypoint, enableInternet: false, instance });
      } else {
        const registry = this.ctx.exports.RegistryEgress({ props: {} });
        for (const host of PACKAGE_HOSTS) {
          await container.interceptOutboundHttp(host, registry);
          await container.interceptOutboundHttps(host, registry);
        }
        const image = container.images?.[runtime];
        if (!image) throw new Error("The selected language image is not deployed.");
        container.start({ image, entrypoint, enableInternet: false, instance });
      }
      await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    })();
    try { await this.starting; } finally { this.starting = null; }
  }
  async prepareSourceAndSetup() {
    const runtime = await this.ctx.storage.get("runtime");
    const sourceKey = await this.ctx.storage.get("source_key");
    const source = await this.env.PROJECT_SOURCES.get(sourceKey);
    if (!source?.body) throw new Error("The saved project source archive is unavailable.");
    const container = this.ctx.container;
    const unpack = await container.exec(["python3", "-c", UNPACK_SCRIPT], { stdin: "pipe", cwd: "/" });
    if (!unpack.stdin) throw new Error("The isolated source receiver could not be opened.");
    await source.body.pipeTo(unpack.stdin);
    const extracted = await unpack.output();
    if (extracted.exitCode !== 0) throw new Error("Project source archive failed path and size validation.");
    const command = "set +e; " + setupCommand(runtime) +
      " > /tmp/braverton-setup.log 2>&1; code=$?; printf '%s' \"$code\" > /tmp/braverton-setup.exit; exit \"$code\"";
    await container.exec(["bash", "-lc", command], { cwd: "/workspace", stdout: "ignore", stderr: "ignore" });
    await this.ctx.storage.put("status", "installing");
    await this.ctx.storage.put("ready_checks", 0);
    await this.ctx.storage.setAlarm(Date.now() + 2500);
  }

  async lockPackageEgress() {
    const container = this.ctx.container;
    for (const host of PACKAGE_HOSTS) {
      const deny = this.ctx.exports.DenyEgress({ props: {} });
      await container.interceptOutboundHttp(host, deny);
      await container.interceptOutboundHttps(host, deny);
    }
  }

  async readSetupExit() {
    const process = await this.ctx.container.exec(["bash", "-lc", "if [ -f /tmp/braverton-setup.exit ]; then cat /tmp/braverton-setup.exit; else printf pending; fi"], { cwd: "/workspace" });
    const output = await process.output();
    return decoder.decode(output.stdout).trim();
  }

  async readLog() {
    try {
      const process = await this.ctx.container.exec(["bash", "-lc", "(tail -c 1500 /tmp/braverton-setup.log 2>/dev/null; tail -c 1500 /tmp/braverton-preview.log 2>/dev/null) || true"], { cwd: "/workspace" });
      const output = await process.output();
      return decoder.decode(output.stdout).slice(0, 3000);
    } catch { return ""; }
  }

  async launchServer() {
    const runtime = await this.ctx.storage.get("runtime");
    const command = serverCommand(runtime);
    const launch = "nohup bash -lc " + shellQuote(command) + " > /tmp/braverton-preview.log 2>&1 </dev/null & echo $! > /tmp/braverton-app.pid";
    await this.ctx.container.exec(["bash", "-lc", launch], { cwd: "/workspace", env: { PORT: "8080", HOST: "0.0.0.0", ASPNETCORE_URLS: "http://0.0.0.0:8080" }, stdout: "ignore", stderr: "ignore" });
    await this.ctx.storage.put("status", "starting");
    await this.ctx.storage.put("ready_checks", 0);
    await this.ctx.storage.setAlarm(Date.now() + 2000);
  }

  async isReady() {
    try {
      const response = await this.ctx.container.getTcpPort(8080).fetch("http://container/", {
        signal: AbortSignal.timeout(1200),
      });
      return response.status < 500;
    } catch { return false; }
  }

  async alarm() {
    const status = await this.ctx.storage.get("status");
    if (status === "preparing") {
      const container = this.ctx.container;
      if (!container.running) {
        const attempts = Number(await this.ctx.storage.get("prepare_attempts") || 0) + 1;
        await this.ctx.storage.put("prepare_attempts", attempts);
        try { await this.startContainer(await this.ctx.storage.get("runtime")); } catch { /* retry within the bounded startup window */ }
        if (attempts >= 30) {
          await this.ctx.storage.put("status", "failed");
          await this.ctx.storage.put("error_code", "preview_container_start_failed");
          return;
        }
        await this.ctx.storage.setAlarm(Date.now() + 2500);
        return;
      }
      try {
        const probe = await container.exec(["true"], { stdout: "ignore", stderr: "ignore" });
        const code = await probe.exitCode;
        if (code !== 0) throw new Error("Container startup probe failed.");
        await this.prepareSourceAndSetup();
      } catch (error) {
        await this.ctx.storage.put("status", "failed");
        await this.ctx.storage.put("error_code", "preview_source_setup_failed");
        await this.ctx.storage.put("error_detail", error instanceof Error ? error.message.slice(0, 500) : "Preview setup failed.");
      }
      return;
    }
    if (status === "installing") {
      const exit = await this.readSetupExit();
      if (exit === "pending") {
        await this.ctx.storage.setAlarm(Date.now() + 2500);
        return;
      }
      await this.lockPackageEgress();
      if (exit !== "0") {
        await this.ctx.storage.put("status", "failed");
        await this.ctx.storage.put("error_code", "framework_dependency_install_failed");
        await this.ctx.storage.put("error_detail", await this.readLog());
        return;
      }
      try {
        const snapshot = await this.ctx.container.snapshotContainer({ name: "braverton-live-preview-" + String(await this.ctx.storage.get("revision")) });
        await this.ctx.storage.put("snapshot_id", snapshot.id);
        const runtime = await this.ctx.storage.get("runtime");
        await this.ctx.storage.put("snapshot_image", this.ctx.container.images?.[runtime] || null);
      } catch {
        await this.ctx.storage.put("snapshot_id", null);
      }
      await this.launchServer();
      return;
    }
    if (status === "starting") {
      if (await this.isReady()) {
        await this.ctx.storage.put("status", "ready");
        await this.ctx.storage.put("error_code", null);
        return;
      }
      const checks = Number(await this.ctx.storage.get("ready_checks") || 0) + 1;
      await this.ctx.storage.put("ready_checks", checks);
      if (checks >= 60) {
        await this.ctx.storage.put("status", "failed");
        await this.ctx.storage.put("error_code", "preview_server_not_ready");
        await this.ctx.storage.put("error_detail", await this.readLog());
        return;
      }
      await this.ctx.storage.setAlarm(Date.now() + 2000);
    }
  }

  async ensureServer() {
    const runtime = await this.ctx.storage.get("runtime");
    const snapshotId = await this.ctx.storage.get("snapshot_id");
    const snapshotImage = await this.ctx.storage.get("snapshot_image");
    const status = await this.ctx.storage.get("status");
    const container = this.ctx.container;
    if (container.running) {
      await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
      return;
    }
    if (status === "failed" || status === "stopped") return;
    const currentImage = this.ctx.container.images?.[runtime] || null;
    if (snapshotId && snapshotImage && snapshotImage === currentImage) {
      try {
        await this.startContainer(runtime, snapshotId);
        await this.launchServer();
        return;
      } catch {
        await this.ctx.storage.put("snapshot_id", null);
        await this.ctx.storage.put("snapshot_image", null);
      }
    }
    await this.startContainer(runtime);
    await this.ctx.storage.put("status", "preparing");
    await this.ctx.storage.put("prepare_attempts", 0);
    await this.ctx.storage.setAlarm(Date.now() + 2500);
  }

  async status() {
    await this.ensureServer();
    const ready = this.ctx.container.running && await this.isReady();
    const runtime = await this.ctx.storage.get("runtime");
    const revision = await this.ctx.storage.get("revision");
    const currentStatus = await this.ctx.storage.get("status");
    if (ready && currentStatus !== "ready") await this.ctx.storage.put("status", "ready");
    if (!ready && currentStatus === "ready") {
      await this.ctx.storage.put("status", "starting");
      await this.ctx.storage.put("ready_checks", 0);
      await this.ctx.storage.setAlarm(Date.now() + 2000);
    }
    const latestStatus = await this.ctx.storage.get("status");
    const errorCode = await this.ctx.storage.get("error_code");
    const errorDetail = await this.ctx.storage.get("error_detail");
    return json({
      status: latestStatus || "starting",
      runtime,
      revision,
      error_code: errorCode || null,
      error_detail: typeof errorDetail === "string" ? errorDetail.slice(0, 3000) : null,
    });
  }

  async stop() {
    if (this.ctx.container?.running) await this.ctx.container.destroy("Preview stopped by project owner");
    await this.ctx.storage.put("status", "stopped");
    return json({ status: "stopped" });
  }

  async proxyPreview(request, url) {
    const token = request.headers.get("x-braverton-preview-token") || "";
    const stored = await this.ctx.storage.get("preview_token");
    if (!stored || token !== stored) return new Response("Not found", { status: 404 });
    await this.ensureServer();
    const ready = this.ctx.container.running && await this.isReady();
    if (!ready) {
      if (await this.ctx.storage.get("status") === "ready") {
        await this.ctx.storage.put("status", "starting");
        await this.ctx.storage.put("ready_checks", 0);
        await this.ctx.storage.setAlarm(Date.now() + 2000);
      }
      return new Response("Preview is starting. Retry shortly.", { status: 503, headers: { "Retry-After": "2", "Cache-Control": "no-store" } });
    }
    await this.ctx.container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const path = url.pathname.slice("/preview".length) || "/";
    const target = new URL("http://container:8080" + path + url.search);
    const headers = new Headers(request.headers);
    headers.delete("x-braverton-preview-token");
    return this.ctx.container.getTcpPort(8080).fetch(new Request(target, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
      redirect: "manual",
    }));
  }
}

async function signable(secret, value) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signature)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
async function verifyControl(request, env, projectId) {
  const secret = env.BRAVERTON_LIVE_PREVIEW_CONTROL_SECRET || "";
  if (secret.length < 32) return null;
  const runtime = request.headers.get("x-braverton-runtime") || "";
  const revision = request.headers.get("x-braverton-revision") || "";
  const token = request.headers.get("x-braverton-preview-token") || "";
  const timestamp = request.headers.get("x-braverton-timestamp") || "";
  const bodyHash = request.headers.get("x-braverton-body-sha256") || "";
  const signature = request.headers.get("x-braverton-signature") || "";
  if (!RUNTIMES.has(runtime) || !/^\d{1,16}$/.test(revision) || !/^[A-Za-z0-9_-]{32}$/.test(token) ||
      !/^\d{10}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(bodyHash) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return null;
  const body = request.method === "POST" ? await request.clone().arrayBuffer() : new ArrayBuffer(0);
  const actualHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].map(byte => byte.toString(16).padStart(2, "0")).join("");
  if (actualHash !== bodyHash) return null;
  const expected = await signable(secret, [request.method, projectId, runtime, revision, token, timestamp, bodyHash].join("."));
  if (signature.length !== expected.length) return null;
  let mismatch = 0;
  for (let index = 0; index < signature.length; index += 1) mismatch |= signature.charCodeAt(index) ^ expected.charCodeAt(index);
  if (mismatch !== 0) return null;
  return { runtime, revision: Number(revision), token };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const control = url.pathname.match(/^\/control\/projects\/([0-9a-f-]{36})$/i);
    if (control && validProjectId(control[1]) && ["POST", "GET", "DELETE"].includes(request.method)) {
      const projectId = control[1];
      const signed = await verifyControl(request, env, projectId);
      if (!signed) return new Response("Unauthorized", { status: 401 });
      const stub = env.PROJECT_PREVIEWS.get(env.PROJECT_PREVIEWS.idFromName(projectId));
      if (request.method === "POST") {
        const bytes = await request.arrayBuffer();
        if (!bytes.byteLength || bytes.byteLength > MAX_ARCHIVE_BYTES) return json({ error: "Preview source archive exceeds the 8 MB limit." }, 413);
        const sourceKey = "sources/" + projectId + "/current.zip";
        await env.PROJECT_SOURCES.put(sourceKey, bytes, { httpMetadata: { contentType: "application/zip" } });
        const response = await stub.fetch("https://internal/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runtime: signed.runtime, revision: signed.revision, preview_token: signed.token, source_key: sourceKey }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) return json(result, response.status);
        return json({ ...result, preview_url: url.origin + "/p/" + projectId + "/" + signed.token + "/" }, 202);
      }
      if (request.method === "GET") {
        const response = await stub.fetch("https://internal/status");
        const result = await response.json().catch(() => ({}));
        return json({ ...result, preview_url: url.origin + "/p/" + projectId + "/" + signed.token + "/" }, response.status);
      }
      const response = await stub.fetch("https://internal/stop", { method: "POST" });
      return response;
    }
    const preview = url.pathname.match(/^\/p\/([0-9a-f-]{36})\/([A-Za-z0-9_-]{32})(\/.*)?$/i);
    if (preview && validProjectId(preview[1])) {
      const projectId = preview[1];
      const token = preview[2];
      const stub = env.PROJECT_PREVIEWS.get(env.PROJECT_PREVIEWS.idFromName(projectId));
      const path = preview[3] || "/";
      const internal = new URL("https://internal/preview" + path + url.search);
      const headers = new Headers(request.headers);
      headers.set("x-braverton-preview-token", token);
      return stub.fetch(new Request(internal, {
        method: request.method,
        headers,
        body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
        redirect: "manual",
      }));
    }
    return new Response("Not found", { status: 404 });
  },
};

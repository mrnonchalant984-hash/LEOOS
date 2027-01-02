"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import type { FormEvent } from "react";
import { SkillSlashPicker } from "@/components/skills/SkillSlashPicker";
import {
  Bot,
  Mic,
  Send,
  Trash2,
  Image as ImageIcon,
  Video,
  Sparkles,
  Lightbulb,
  Wrench,
  Code2,
  X,
  Volume2,
  Plus,
  Camera,
  Paperclip,
  Search,
  Brain,
  Globe2,
  Loader2,
  Settings2,
  MessageSquare,
  PlusCircle,
  History,
  UserCircle,
  CreditCard,
  Library,
  Compass,
  Download,
  Share2,
  Laptop,
  PanelLeftClose,
  Menu,
  Bookmark,
  Trash,
  Users,
  Video as VideoIcon,
  ChevronRight,
  CheckCircle2,
  Github,
  Plug,
  Palette,
  Puzzle,
  Copy,
  RefreshCw,
  Monitor,
} from "lucide-react";
import { createBrowserClient } from "@supabase/ssr";
import { GoogleGenAI, Modality } from "@google/genai";
import type { LucideIcon } from "lucide-react";
import { CodaAvatar } from "@/components/CodaAvatar";
import { BramWorkspacePreview } from "@/components/BramWorkspacePreview";
import { StylePresetSelector } from "@/components/preview/StylePresetSelector";
import { ChatGeneratedImage } from "@/components/bram/ChatGeneratedImage";
import type { DesignPresetId } from "@/lib/design-presets";
import { readJsonResponse } from "@/lib/ai/read-json-response";
import { ProjectImportCard } from "@/components/bram/ProjectImportCard";
import { IntegrationDeploymentCard, type IntegrationCardData } from "@/components/bram/IntegrationDeploymentCard";
import { AgentFaceAvatar } from "@/components/bram/AgentFaceAvatar";

type ChatDocument = {
  assetId: string;
  fileName: string;
  mimeType: string;
  previewText?: string;
  previewUrl: string;
  downloadUrl: string;
};
type ChatCitation = { title?: string; url: string };
type ChatImage = { assetId: string; fileName: string; mimeType: string; previewUrl: string };
type Msg = {
  role: "user" | "assistant";
  content: string;
  selectedToolLabel?: string;
  image?: string;
  generatedImages?: Array<{ image: string; assetId: string; platformCreditsCharged?: number }>;
  video?: string;
  assetId?: string;
  voiceTurnId?: string;
  voicePlaybackState?: "preparing" | "playing" | "ended" | "failed";
  voiceCurrentTime?: number;
  voiceDuration?: number;
  documents?: ChatDocument[];
  images?: ChatImage[];
  citations?: ChatCitation[];
  integrationCard?: IntegrationCardData | null;
  workforceCard?: {
    id: string; name: string; objective: string; status: string;
    agents: Array<{ id: string; name: string; role: string; description: string; avatar_seed: string; capabilities: string[]; status: string }>;
    runStatus?: "idle" | "working" | "completed" | "failed";
    outputs?: Array<{ agent_id: string; name: string; role: string; output: string; status: "completed" | "failed" }>;
    events?: Array<{ id: number; event_type: string; message: string; created_at: string }>;
  };
};
type ChatHistoryItem = { id: string; title: string; updatedAt: number };
type MemoryItem = { id: string; memory: string; source?: string; created_at?: string };
type RemotePairing = { id: string; created_device_name: string; paired_device_name?: string | null; status: "pending" | "paired" | "revoked" | "expired"; expires_at: string; paired_at?: string | null; last_seen_at?: string | null; created_at?: string };
type RemoteEvent = { id: number; event_type: string; payload: { text?: string; [key: string]: unknown }; device_id: string; created_at: string };
const LIVE_VOICE_SYSTEM_INSTRUCTION = "You are Bram, the conversational assistant inside Braverton. Listen carefully, answer the user directly, and keep spoken responses natural and concise.";

type VoiceStatus =
  | "Idle"
  | "Connecting"
  | "Listening"
  | "Thinking"
  | "Speaking"
  | "Muted"
  | "Reconnecting"
  | "Error"
  | "Ended"
  | "Bram Voice ready · speak naturally";
type ToolOption = { name: string; description: string };
type CustomAgentOption = { id: string; name: string; description: string; allowed_tools: string[] };
type ModelOption = { id: string; name: string; description: string; recommended?: boolean; locked?: boolean; badge?: string; requiredPlan?: string; previewLimit?: number };
type OfflineDraft = { text: string; mode: "normal" | "deep" | "tools"; selectedToolName?: string; selectedAgentId?: string; savedAt: string };
type GeminiLiveSession = Awaited<ReturnType<GoogleGenAI["live"]["connect"]>>;
const OFFLINE_DRAFT_KEY = "leo_offline_chat_draft_v1";
const CHAT_DOCUMENT_EXTENSIONS = /\.(pdf|docx|pptx|xlsx|txt|md|csv|json)$/i;
const PDF_MIME_TYPE = "application/pdf";

type BramChecklistItem = { id: string; text: string; completed: boolean };
type BramProjectResource = { id: string; title: string; url: string; publisher?: string | null; description?: string | null; source_type: string; created_at: string };
type BramToolActivity = { id: number; tool_name: string; event_type: string; status: string; is_error: boolean; created_at: string };

function extractBramChecklist(content: string): BramChecklistItem[] {
  return content.split(/\r?\n/).flatMap((line, index) => {
    const match = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
    return match ? [{ id: `task-${index}`, text: match[2].trim(), completed: match[1].toLowerCase() === 'x' }] : [];
  }).slice(0, 200);
}

function isCurrentResearchRequest(message: string) {
  // Any explicit public URL or research request must use the tool-enabled chat
  // route; the lightweight streaming route does not expose execution tools.
  const hasPublicUrl = /https?:\/\/[^\s<>()]+/i.test(message);
  const asksToInspectSite = /\b(search|research|browse|inspect|read|fetch|crawl|summari[sz]e|analy[sz]e|look at)\b.{0,80}\b(this|that|the|a|an)?\s*(website|web site|site|webpage|web page|domain|url|link|page)\b/i.test(message);
  const asksToSearchOnline = /\b(search|research|look up|find|check)\b.{0,60}\b(web|internet|online)\b/i.test(message);
  const asksToResearchTopic = /\b(search|research|look up|browse|find)\b/i.test(message) && !/\b(?:do not|don't|never|not)\b.{0,32}\b(search|research|look up|browse|find)\b/i.test(message);
  return hasPublicUrl || asksToInspectSite || asksToSearchOnline || asksToResearchTopic ||
    /\b(search (the )?web|web search|look (it )?up online|google (it|search)|find (current|recent|latest|today'?s?) (news|information|price|updates?)|browse (the )?web|research (this|the|online)|sources? and citations?|latest|current|currently|today|tonight|this week|this month|recent|right now|as of \d{4}|202[5-9]|news|price|pricing today|availability|release notes|newly released|updated recently)\b/i.test(message);
}function resampleTo16k(samples: Float32Array, sourceRate: number) {
  if (sourceRate === 16000) return samples;
  const ratio = sourceRate / 16000;
  const output = new Float32Array(Math.max(1, Math.floor(samples.length / ratio)));
  for (let index = 0; index < output.length; index += 1) {
    const start = Math.floor(index * ratio);
    const end = Math.min(samples.length, Math.floor((index + 1) * ratio));
    let total = 0;
    for (let sample = start; sample < end; sample += 1) total += samples[sample];
    output[index] = total / Math.max(1, end - start);
  }
  return output;
}

function encodePcm16(samples: Float32Array) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(index * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

function decodePcm16(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(Math.floor(bytes.length / 2));
  for (let index = 0; index < samples.length; index += 1) samples[index] = view.getInt16(index * 2, true) / 0x8000;
  return samples;
}
function getBrowserSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? createBrowserClient(url, key) : null;
}
function getRemoteDeviceId() {
  try {
    const key = "leo_remote_device_id";
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-f0-9-]{36}$/i.test(existing)) return existing;
    const id = window.crypto.randomUUID();
    window.localStorage.setItem(key, id);
    return id;
  } catch { return "web-device"; }
}

function fenceUnwrappedSourceCode(content: string) {
  return content.split(/(```[\s\S]*?```)/g).map(segment => {
    if (segment.startsWith('```')) return segment;
    const sourceMarker = /(?:^|\n)(?:['\"]use client['\"];|export default function\b)/.test(segment);
    if (!sourceMarker) return segment;
    return '\n\n```tsx\n' + segment.trim() + '\n```\n\n';
  }).join('');
}
function extractPlainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return extractPlainText(node.props.children);
  return "";
}

function MarkdownCodeBlock({ children, onOpenPreview, onSaveCode }: { children: ReactNode; onOpenPreview?: (code: string) => void; onSaveCode?: (code: string) => void }) {
  // rehype-highlight wraps tokens in nested React elements; never stringify those
  // elements because that produces "[object Object]" instead of source text.
  const code = extractPlainText(children);
  return <details className="group relative my-3 min-w-0 max-w-full overflow-hidden rounded-xl border border-white/10 bg-[#09090d]">
    <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-zinc-300">
      <span>Source code <span className="ml-2 text-[10px] text-zinc-600">TSX</span></span>
      <span className="shrink-0 text-[10px] font-normal text-zinc-500">Expand to inspect · Copy / Save</span>
    </summary>
    <div className="relative border-t border-white/10">
      <div className="absolute right-2 top-2 z-10 flex items-center gap-1">
        <button type="button" onClick={() => { if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(code); }} aria-label="Copy code" title="Copy code" className="rounded-lg border border-white/10 bg-[#1b1b22] px-2.5 py-1.5 text-[10px] text-zinc-300"><Copy size={12}/> Copy</button>
        {onSaveCode && <button type="button" onClick={() => onSaveCode(code)} className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1.5 text-[10px] text-emerald-200" title="Save the code from the immediately preceding assistant response into the active project workspace" >Save to Project</button>}
        {onOpenPreview && <button type="button" onClick={() => onOpenPreview(code)} className="rounded-lg border border-sky-400/20 bg-sky-400/10 px-2.5 py-1.5 text-[10px] text-sky-200">Open in Preview</button>}
      </div>
      <pre className="m-0 max-w-full overflow-x-auto p-4 pr-24 text-xs leading-6 text-zinc-200">{children}</pre>
    </div>
  </details>;
}
function friendlyToolActivityLabel(toolName: string, completed = false) {
  const name = toolName.toLowerCase();
  if (/github.*connect|connect.*github/.test(name)) return completed ? "GitHub connected" : "Connecting GitHub";
  if (/web|research|search|browser/.test(name)) return completed ? "Web searched" : "Researching web…";
  if (["create_project", "save_project_files", "create_project_preview"].includes(name)) {
    return completed ? "Project created" : "Creating project";
  }
  const githubActivity: Record<string, [string, string]> = {
    github_list_repositories: ["Inspecting authorized repositories", "Repositories inspected"],
    github_repository_tree: ["Inspecting repository files", "Repository files inspected"],
    github_read_file: ["Reading source file", "Source file read"],
    github_create_branch: ["Creating working branch", "Working branch created"],
    github_apply_changes: ["Updating repository files", "Repository files updated"],
    github_commit_files: ["Committing repository changes", "Repository changes committed"],
    github_actions_runs: ["Checking GitHub Actions", "GitHub Actions checked"],
    github_commit_diff: ["Reviewing commit diff", "Commit diff reviewed"],
    github_pull_requests: ["Reviewing pull requests", "Pull requests reviewed"],
    github_create_pull_request: ["Creating pull request", "Pull request created"],
  };
  if (githubActivity[name]) return githubActivity[name][completed ? 1 : 0];
  if (/image/.test(name)) return completed ? "Image generated" : "Generating image…";
  if (/preview|build/.test(name)) return completed ? "Task completed" : "Working…";
  if (/github|repository/.test(name)) return completed ? "Project updated" : "Updating project…";
  if (/project|save_project/.test(name)) return completed ? "Project saved" : "Saving project…";
  if (/read|document|file/.test(name)) return completed ? "Files read" : "Reading files…";
  return completed ? "Task completed" : "Working…";
}

function removeRawToolResultJson(content: string) {
  const isToolResult = (value: unknown) => {
    if (Array.isArray(value)) return value.length === 0 || value.every(item => item && typeof item === 'object' && ('project_name' in item || 'access_scope' in item));
    return Boolean(value && typeof value === 'object' && (('status' in value && (value as Record<string, unknown>).status === 'plan_recorded') || ('tool_name' in value && ['list_projects', 'report_execution_plan'].includes(String((value as Record<string, unknown>).tool_name)))));
  };
  let next = content
    .replace(/(?:^|\n)\[(?:Completed|Failed)\]\s+[a-z0-9_]+\s*\n[\s\S]*?(?=\n\[(?:Completed|Failed)\]\s+|$)/gi, '')
    .replace(/Bram couldn't finish the final response[^\n]*/gi, '')
    .replace(/Gemini reached the output-token limit[^\n]*/gi, '')
    .replace(/HTTP\s+50[023][^\n]*/gi, '');
  next = next.replace(/\x60\x60\x60(?:json)?\s*([\s\S]*?)\s*\x60\x60\x60/gi, (block, body: string) => {
    try { return isToolResult(JSON.parse(body.trim())) ? '' : block; } catch { return block; }
  });
  try { if (isToolResult(JSON.parse(next.trim()))) return ''; } catch {}
  let output = '';
  let cursor = 0;
  for (let start = 0; start < next.length; start += 1) {
    if (next[start] !== '{' && next[start] !== '[') continue;
    const stack: string[] = [];
    let inString = false;
    let escaped = false;
    let end = -1;
    for (let index = start; index < next.length; index += 1) {
      const char = next[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
        continue;
      }
      if (char === '"') { inString = true; continue; }
      if (char === '{' || char === '[') stack.push(char);
      else if (char === '}' || char === ']') {
        const expected = char === '}' ? '{' : '[';
        if (stack.pop() !== expected) break;
        if (!stack.length) { end = index; break; }
      }
    }
    if (end < start || start < cursor) continue;
    try {
      if (isToolResult(JSON.parse(next.slice(start, end + 1)))) {
        output += next.slice(cursor, start);
        cursor = end + 1;
        start = end;
      }
    } catch {}
  }
  return (output + next.slice(cursor)).replace(/\n{3,}/g, '\n\n').trim();
}
function BramMarkdown({ content, onOpenPreview, onSaveCode }: { content: string; onOpenPreview?: (code: string) => void; onSaveCode?: (code: string) => void }) {
  const normalizedContent = fenceUnwrappedSourceCode(removeRawToolResultJson(content).replace(/\\n/g, '\n'));
  return <div className="leo-markdown min-w-0 break-words text-sm leading-6">
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0 whitespace-pre-wrap break-words">{children}</p>,
        h1: ({ children }) => <h1 className="mb-3 mt-5 text-xl font-bold text-white">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-2 mt-5 text-lg font-bold text-white">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-4 text-base font-semibold text-white">{children}</h3>,
        ul: ({ children }) => <ul className="mb-3 ml-5 list-disc space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 ml-5 list-decimal space-y-1">{children}</ol>,
        li: ({ children }) => <li className="pl-1">{children}</li>,
        blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-violet-400/60 pl-4 text-zinc-400">{children}</blockquote>,
        a: ({ href, children }) => href?.startsWith("internal:") ? <span className="text-zinc-400">{children}</span> : href?.startsWith("/") ? <a href={href} className="text-sky-300 underline decoration-sky-300/30 underline-offset-2 hover:text-sky-200">{children}</a> : <a href={href} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline decoration-sky-300/30 underline-offset-2 hover:text-sky-200">{children}</a>,
        table: ({ children }) => <div className="overflow-x-auto w-full my-4 rounded-xl border border-white/10"><table className="min-w-[600px] w-full border-collapse text-left text-sm">{children}</table></div>,
        th: ({ children }) => <th className="bg-white/5 px-3 py-2.5 border-b border-white/10 font-semibold">{children}</th>,
        td: ({ children }) => <td className="px-3 py-2.5 border-b border-white/10 align-top">{children}</td>,
        pre: ({ children }) => <MarkdownCodeBlock onOpenPreview={onOpenPreview} onSaveCode={onSaveCode}>{children}</MarkdownCodeBlock>,
        code: ({ children, className }) => <code className={className || "rounded bg-white/10 px-1.5 py-0.5 text-violet-200"}>{children}</code>,
        hr: () => <hr className="my-4 border-white/10" />,
      }}>
      {normalizedContent}
    </ReactMarkdown>
  </div>;
}
export function LEOWidget({ full = false, initialSessionId = "", embedded = false, initialProjectId = "", initialProjectName = "", initialPrompt = "" }: { full?: boolean; initialSessionId?: string; embedded?: boolean; initialProjectId?: string; initialProjectName?: string; initialPrompt?: string }) {
  const router = useRouter();
  const initialPromptApplied = useRef(false);
  const [isGuest, setIsGuest] = useState(true);
  const [guestTrialRemaining, setGuestTrialRemaining] = useState(3);
  const [guestSessionId, setGuestSessionId] = useState("");
  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  useEffect(() => {
    if (initialPrompt && !initialPromptApplied.current) {
      setInput(initialPrompt);
      initialPromptApplied.current = true;
    }
  }, [initialPrompt]);
  const [open, setOpen] = useState(full),
    [workspaceMode, setWorkspaceMode] = useState<"chat" | "work">("work"),
    [workspacePanelView, setWorkspacePanelView] = useState<"preview" | "code">("preview"),
    [mobileWorkspaceTab, setMobileWorkspaceTab] = useState<"chat" | "preview">("chat"),
    [previewUpdateAvailable, setPreviewUpdateAvailable] = useState(false),
    [workProject, setWorkProject] = useState<{ id: string; name: string } | null>(initialProjectId ? { id: initialProjectId, name: initialProjectName || "Current project" } : null),
    [workManifest, setWorkManifest] = useState<{ revision: number; files: Array<{ path: string; size: number; kind: string }>; totalBytes: number } | null>(null),
    [workUploading, setWorkUploading] = useState(false),
    [editingWorkspaceFile, setEditingWorkspaceFile] = useState(""),
    [workspaceFileContent, setWorkspaceFileContent] = useState(""),
    [workspaceFileDirty, setWorkspaceFileDirty] = useState(false),
    [workspaceFileBusy, setWorkspaceFileBusy] = useState(false),
    [workspaceRevisions, setWorkspaceRevisions] = useState<Array<{ revision: number; file_count: number; total_bytes: number; created_at: string | null; current: boolean }>>([]),
    [workspaceHistoryBusy, setWorkspaceHistoryBusy] = useState(false),
    [githubRepository, setGithubRepository] = useState(""),
    [githubSyncBusy, setGithubSyncBusy] = useState(false),
    [githubSyncResult, setGithubSyncResult] = useState<{ repository: string; branch: string; url: string; commit: string; changedFiles: number; verified: boolean } | null>(null),
    [workspaceRuntimeBusy, setWorkspaceRuntimeBusy] = useState(""),
    [workspaceRuntimeResult, setWorkspaceRuntimeResult] = useState<{ operation: string; ok?: boolean; exit_code?: number; stdout?: string; stderr?: string; status?: string; provider?: string; job_id?: string; message?: string } | null>(null),
    [messages, setMessages] = useState<Msg[]>([]),
    [input, setInput] = useState(""),
    [skillSlashQuery, setSkillSlashQuery] = useState(""),
    [skillSlashOpen, setSkillSlashOpen] = useState(false),
    [loading, setLoading] = useState(false),
    [pendingDocuments, setPendingDocuments] = useState<ChatDocument[]>([]),
    [pendingImages, setPendingImages] = useState<ChatImage[]>([]),
    [uploadingDocument, setUploadingDocument] = useState(false),
    [documentBusy, setDocumentBusy] = useState(""),
    [recording, setRecording] = useState(false),
    [dictationActive, setDictationActive] = useState(false),
    [dictationElapsed, setDictationElapsed] = useState(0),
    [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("Idle"),
    [welcomeName, setWelcomeName] = useState("there"),
    [plan, setPlan] = useState<string | null>(null),
    [menu, setMenu] = useState(false),
    [voiceOpen, setVoiceOpen] = useState(false),
    [voice, setVoice] = useState("Kore"),
    [muted, setMuted] = useState(false),
    [voiceLocked, setVoiceLocked] = useState(false),
    [voiceFallbackMode, setVoiceFallbackMode] = useState(false);
  const [designPreset, setDesignPreset] = useState<DesignPresetId>("dark-obsidian");
  const [speakingMessageIndex, setSpeakingMessageIndex] = useState<number | null>(null);
  const [speechPlaybackError, setSpeechPlaybackError] = useState("");
  const [voiceCaption, setVoiceCaption] = useState("");
  const [voiceAwaitingTap, setVoiceAwaitingTap] = useState(false);
  const dictationCancelled = useRef(false);
  const [selectedPreviewElement, setSelectedPreviewElement] = useState<{ selector: string; tag: string; id: string; classes: string; text: string; color: string; backgroundColor: string; fontSize: string; fontFamily: string; margin: string; padding: string } | null>(null);
  const [platformCredits, setPlatformCredits] = useState<number | null>(null);
  const [activityLabel, setActivityLabel] = useState("Thinking");
  const [projectResources, setProjectResources] = useState<{ projectId: string; items: BramProjectResource[] } | null>(null);
  const [projectChecklist, setProjectChecklist] = useState<{ projectId: string; checklist: { title: string; items: BramChecklistItem[] } | null } | null>(null);
  const [workspaceCollectionBusy, setWorkspaceCollectionBusy] = useState(false);
  const [workspaceCollectionError, setWorkspaceCollectionError] = useState("");
  const [savingResourceUrl, setSavingResourceUrl] = useState("");
  const [localLocation, setLocalLocation] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [locationPermissionStatus, setLocationPermissionStatus] = useState<"not_requested" | "requesting" | "granted" | "denied" | "unavailable">("not_requested");
  const [localContextEnabled, setLocalContextEnabled] = useState(false);
  const [toolActivityEvents, setToolActivityEvents] = useState<BramToolActivity[]>([]);
  const [toolActivitySince, setToolActivitySince] = useState("");
  const [toolOptions, setToolOptions] = useState<ToolOption[]>([]);
  const [customAgentOptions, setCustomAgentOptions] = useState<CustomAgentOption[]>([]);
  const [modelOptions, setModelOptions] = useState<ModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState("auto");
  const [modelLoadError, setModelLoadError] = useState("");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelUpgradeOpen, setModelUpgradeOpen] = useState(false);
  const [fastQuotaBannerVisible, setFastQuotaBannerVisible] = useState(false);
  const [planQuotaLock, setPlanQuotaLock] = useState<{ plan: string; limit: number; used: number; resetWindow: 'daily' | 'monthly'; resetsAt: string; recommendedUpgrade?: string | null; reached: boolean } | null>(null);
  const [effort, setEffort] = useState<"standard" | "deep">("standard");
  const [chatSearch, setChatSearch] = useState("");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [microphoneMenuOpen, setMicrophoneMenuOpen] = useState(false);
  const [plusSubmenu, setPlusSubmenu] = useState<"skills" | "connectors" | "design" | "plugins" | null>(null);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDevice, setSelectedAudioDevice] = useState("");
  const [selectedTool, setSelectedTool] = useState<ToolOption | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<CustomAgentOption | null>(null);
  const [toolOptionsError, setToolOptionsError] = useState("");
  const [loadingToolOptions, setLoadingToolOptions] = useState(false);
  const sidRef = useRef("");
  const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([]);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memoryDraft, setMemoryDraft] = useState("");
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryAutoCapture, setMemoryAutoCapture] = useState(false);
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryDraft, setEditingMemoryDraft] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [previewCollapsed, setPreviewCollapsed] = useState(false);
  const sidebarExpanded = sidebarOpen && !(workspaceMode === "work" && !previewCollapsed);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [offlineDraft, setOfflineDraft] = useState<OfflineDraft | null>(null);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [remoteStatus, setRemoteStatus] = useState("");
  const [remoteCode, setRemoteCode] = useState("");
  const [remoteClaimCode, setRemoteClaimCode] = useState("");
  const [remotePairings, setRemotePairings] = useState<RemotePairing[]>([]);
  const [remoteSessionId, setRemoteSessionId] = useState("");
  const [remoteEvents, setRemoteEvents] = useState<RemoteEvent[]>([]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryPrompt = params.get("prompt");
    let stagedPrompt = "";
    try {
      stagedPrompt = window.sessionStorage.getItem("braverton:initial-prompt") || "";
      window.sessionStorage.removeItem("braverton:initial-prompt");
    } catch { /* Query-based handoffs from older links remain supported. */ }
    const initialPrompt = queryPrompt || stagedPrompt;
    if (!initialPrompt) return;
    const timer = window.setTimeout(() => setInput(initialPrompt.slice(0, 80000)), 0);
    if (queryPrompt) {
      params.delete("prompt");
      const query = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    }
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!initialProjectId) return;
    let active = true;
    void fetch(`/api/workspaces/${encodeURIComponent(initialProjectId)}/source`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Project source context could not be loaded.");
        if (active) setWorkManifest(result.data);
      })
      .catch(cause => {
        if (active) setError(cause instanceof Error ? cause.message : "Project source context could not be loaded.");
      });
    return () => { active = false; };
  }, [initialProjectId, initialProjectName]);
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  // Reuse the conversation list already loaded for the sidebar; greeting must not
  // trigger a second request or an extra model generation.
  const returningTopic = chatHistory.find(item => item && typeof item.id === 'string' && item.id !== sidRef.current && typeof item.title === 'string' && item.title.trim() && !/^new chat$/i.test(item.title.trim()))?.title.trim().slice(0, 72) || "";
  useEffect(() => {
    if (!workProject?.id) return;
    let cancelled = false;
    void (async () => {
      try {
        const accessToken = await token();
        if (cancelled) return;
        setWorkspaceCollectionBusy(true);
        setWorkspaceCollectionError("");
        const response = await fetch(`/api/bram/workspace?project_id=${encodeURIComponent(workProject.id)}`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Project collections could not be loaded.");
        if (!cancelled) {
          setProjectResources({ projectId: workProject.id, items: Array.isArray(data.resources) ? data.resources : [] });
          setProjectChecklist({
            projectId: workProject.id,
            checklist: data.checklist ? {
              title: data.checklist.title || "Implementation checklist",
              items: Array.isArray(data.checklist.items) ? data.checklist.items : [],
            } : null,
          });
        }
      } catch (cause) {
        if (!cancelled) setWorkspaceCollectionError(cause instanceof Error ? cause.message : "Project collections could not be loaded.");
      } finally { if (!cancelled) setWorkspaceCollectionBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [workProject?.id]);

  useEffect(() => {
    if (!toolActivitySince) return;
    let cancelled = false;
    let cursor = 0;
    const stopAt = Date.now() + (loading ? 60_000 : 3_000);
    const poll = async () => {
      try {
        const accessToken = await token();
        const response = await fetch(`/api/bram/activity?session_id=${encodeURIComponent(sidRef.current)}&after=${cursor}&since=${encodeURIComponent(toolActivitySince)}`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json();
        const events = Array.isArray(data.events) ? data.events as BramToolActivity[] : [];
        if (cancelled || !events.length) return;
        cursor = Math.max(cursor, ...events.map(event => Number(event.id) || 0));
        setToolActivityEvents(current => [...current, ...events].slice(-30));
        const latest = events[events.length - 1];
        if (latest.event_type === "started") {
          setActivityLabel(friendlyToolActivityLabel(latest.tool_name));
        } else if (latest.event_type === "completed") setActivityLabel(friendlyToolActivityLabel(latest.tool_name, true));
        else if (latest.event_type === "failed") setActivityLabel("Checking tool error");
      } catch { /* Activity polling is supplemental; the chat request remains authoritative. */ }
    };
    void poll();
    const timer = window.setInterval(() => {
      if (!loading && Date.now() >= stopAt) {
        window.clearInterval(timer);
        return;
      }
      void poll();
    }, 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [loading, toolActivitySince]);

  // While Bram is building, follow the active project's persisted source revisions.
  // This makes each saved file appear in Code without replacing unsaved user edits.
  useEffect(() => {
    if (!loading || !workProject?.id) return;
    let cancelled = false;
    let inFlight = false;
    const refreshSource = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const accessToken = await token();
        if (cancelled) return;
        const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.data || cancelled) return;
        const nextManifest = result.data as { revision: number; files: Array<{ path: string; size: number; kind: string }>; totalBytes: number };
        setWorkManifest(current => !current || Number(nextManifest.revision) > Number(current.revision) ? nextManifest : current);
        if (editingWorkspaceFile && !workspaceFileDirty && !workspaceFileBusy) {
          const fileResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source?path=${encodeURIComponent(editingWorkspaceFile)}`, {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            cache: "no-store",
          });
          const fileResult = await fileResponse.json().catch(() => ({}));
          if (!cancelled && fileResponse.ok && typeof fileResult.data?.content === "string") {
            setWorkspaceFileContent(fileResult.data.content);
          }
        }
      } catch { /* The final source read-back remains authoritative. */ }
      finally { inFlight = false; }
    };
    void refreshSource();
    const timer = window.setInterval(() => { void refreshSource(); }, 1200);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [loading, workProject?.id, editingWorkspaceFile, workspaceFileDirty, workspaceFileBusy]);

  useEffect(() => {
    const handleWorkspaceSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string; projectName?: string }>).detail;
      if (!detail || typeof detail.projectId !== "string" || !/^[0-9a-f-]{36}$/i.test(detail.projectId)) return;
      const project = {
        id: detail.projectId,
        name: detail.projectName?.trim() || (workProject?.id === detail.projectId ? workProject.name : "Saved project"),
      };
      setWorkProject(project);
      setWorkspaceMode("work");
      setMobileWorkspaceTab("preview");
      const nextUrl = new URL(window.location.pathname + window.location.search, window.location.origin);
      nextUrl.searchParams.set("project_id", project.id);
      nextUrl.searchParams.set("project_name", project.name);
      window.history.replaceState({}, "", nextUrl.toString());
      void (async () => {
        const accessToken = await token();
        const response = await fetch(`/api/workspaces/${encodeURIComponent(project.id)}/source`, {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.data) setWorkManifest(data.data);
      })().catch(() => setError("The project was saved, but its file list could not be refreshed."));
    };
    window.addEventListener("bram:workspace-saved", handleWorkspaceSaved);
    return () => window.removeEventListener("bram:workspace-saved", handleWorkspaceSaved);
  }, [workProject?.id, workProject?.name]);

  useEffect(() => {
    if (loading || !workProject?.id) return;
    const latestSave = [...toolActivityEvents].reverse().find(event =>
      event.tool_name === 'save_project_files' &&
      event.event_type === 'completed' &&
      event.status === 'succeeded' &&
      !event.is_error &&
      event.id > lastWorkspaceSaveEventIdRef.current
    );
    if (!latestSave) return;
    lastWorkspaceSaveEventIdRef.current = latestSave.id;
    window.dispatchEvent(new CustomEvent('bram:workspace-saved', {
      detail: { projectId: workProject.id, savedAt: latestSave.created_at },
    }));
    void (async () => {
      const accessToken = await token();
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.data) setWorkManifest(data.data);
    })().catch(() => {
      setError('Workspace files were saved, but the file list could not be refreshed.');
    });
  }, [loading, toolActivityEvents, workProject?.id]);

  useEffect(() => {
    const latestPreviewUpdate = [...toolActivityEvents].reverse().find(event =>
      event.id > lastPreviewUpdateEventIdRef.current &&
      ["save_project_files", "create_project_preview", "create_project"].includes(event.tool_name) &&
      event.event_type === "completed" &&
      event.status === "succeeded" &&
      !event.is_error
    );
    if (latestPreviewUpdate) {
      lastPreviewUpdateEventIdRef.current = latestPreviewUpdate.id;
      setPreviewUpdateAvailable(mobileWorkspaceTab !== "preview");
    }
  }, [toolActivityEvents, mobileWorkspaceTab]);

  useEffect(() => {
    const updateNetworkState = () => setNetworkOnline(navigator.onLine);
    updateNetworkState();
    window.addEventListener("online", updateNetworkState);
    window.addEventListener("offline", updateNetworkState);
    return () => {
      window.removeEventListener("online", updateNetworkState);
      window.removeEventListener("offline", updateNetworkState);
    };
  }, []);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(OFFLINE_DRAFT_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as OfflineDraft;
        if (typeof parsed.text === "string" && (parsed.mode === "normal" || parsed.mode === "deep" || parsed.mode === "tools")) queueMicrotask(() => setOfflineDraft(parsed));
      }
    } catch {
      window.localStorage.removeItem(OFFLINE_DRAFT_KEY);
    }
  }, []);
  const [remoteCursor, setRemoteCursor] = useState(0);
  const [remoteMessage, setRemoteMessage] = useState("");
  const [videoConfirmPrompt, setVideoConfirmPrompt] = useState("");
  const [videoDuration, setVideoDuration] = useState(8);
  const [videoAspectRatio, setVideoAspectRatio] = useState<"landscape" | "portrait">("landscape");
  const [videoCreditsPerSecond, setVideoCreditsPerSecond] = useState<number | null>(null);
  const [videoCreditsAvailable, setVideoCreditsAvailable] = useState<number | null>(null);
  const [activeVideoJobId, setActiveVideoJobId] = useState("");
  const [videoStatus, setVideoStatus] = useState("");
  const [error, setError] = useState("");
  const [failedChatPrompt, setFailedChatPrompt] = useState("");
  const partialResponseRef = useRef("");
  const [sharingAssetId, setSharingAssetId] = useState("");
  const [sharedAssetStatus, setSharedAssetStatus] = useState<{ id: string; message: string } | null>(null);
  const lastWorkspaceSaveEventIdRef = useRef(0);
  const lastPreviewUpdateEventIdRef = useRef(0);
  const chatAbortController = useRef<AbortController | null>(null);
  const [activeChatId, setActiveChatId] = useState("");
  const media = useRef<MediaRecorder | null>(null);
  const voiceLoopActive = useRef(false);
  const voiceLoopAudioContext = useRef<AudioContext | null>(null);
  const voiceLoopAnalyser = useRef<AnalyserNode | null>(null);
  const voiceMonitorTimer = useRef<number | null>(null);
  const voicePlayback = useRef<HTMLAudioElement | null>(null);
  const voiceLoopPlaybackSource = useRef<AudioBufferSourceNode | null>(null);
  const voicePlaybackTimer = useRef<number | null>(null);
  const voicePlaybackStartedAt = useRef(0);
  const voiceTurnAbort = useRef<AbortController | null>(null);
  const chunks = useRef<Blob[]>([]);
  const pc = useRef<RTCPeerConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const geminiLiveSession = useRef<GeminiLiveSession | null>(null);
  const liveAudioContext = useRef<AudioContext | null>(null);
  const liveMicSource = useRef<MediaStreamAudioSourceNode | null>(null);
  const liveMicProcessor = useRef<ScriptProcessorNode | null>(null);
  const liveSilentGain = useRef<GainNode | null>(null);
  const livePlaybackSources = useRef<Set<AudioBufferSourceNode>>(new Set());
  const livePlaybackAt = useRef(0);
  const liveSessionTimer = useRef<number | null>(null);
  const liveSessionActive = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatPinnedToBottom = useRef(true);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  useEffect(() => {
    if (!dictationActive || !recording) return;
    const timer = window.setInterval(() => setDictationElapsed(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [dictationActive, recording]);
  useEffect(() => {
    const textarea = document.getElementById("bram-message-input") as HTMLTextAreaElement | null;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 180) + "px";
  }, [input]);

  const [replacingImageId, setReplacingImageId] = useState<string | null>(null);
  useEffect(() => {
    chatPinnedToBottom.current = true;
  }, [activeChatId]);
  useEffect(() => {
    if (!chatPinnedToBottom.current) return;
    const frame = window.requestAnimationFrame(() => {
      const element = chatScrollRef.current;
      if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, loading, memoryOpen]);
  useEffect(() => {
    const sid = initialSessionId || localStorage.getItem("leo_chat_id") || crypto.randomUUID();
    sidRef.current = sid;
    queueMicrotask(() => setActiveChatId(sid));
    localStorage.setItem("leo_chat_id", sid);
    try {
      const saved = JSON.parse(localStorage.getItem("leo_chat_sessions") || "[]");
      if (Array.isArray(saved)) queueMicrotask(() => setChatHistory(saved.filter((item) => item && typeof item.id === "string" && typeof item.title === "string").slice(0, 30)));
    } catch {}
    const s = getBrowserSupabase();
    (async () => {
      try {
        const session = s ? (await s.auth.getSession()).data.session : null;
        setIsGuest(!session);
        if (session) void refreshPlanQuota(session.access_token);
        if (!session) {
          let guestId = "";
          try { guestId = sessionStorage.getItem("braverton:guest-session") || ""; } catch {}
          if (!/^[0-9a-f-]{36}$/i.test(guestId)) guestId = crypto.randomUUID();
          try { sessionStorage.setItem("braverton:guest-session", guestId); } catch {}
          setGuestSessionId(guestId);
          let used = 0;
          try { used = Math.max(0, Math.min(3, Number(localStorage.getItem("braverton:guest-trial:" + guestId) || 0) || 0)); } catch {}
          setGuestTrialRemaining(Math.max(0, 3 - used));
          if (used >= 3) setSignInPromptOpen(true);
        }
        if (session) {
          const creditResponse = await fetch('/api/credits', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
          if (creditResponse.ok) { const creditData = await creditResponse.json(); setPlatformCredits(Number.isSafeInteger(creditData.platform_credits) ? creditData.platform_credits : null); }
          const historyResponse = await fetch('/api/chat?list=1', { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
          if (historyResponse.ok) {
            const historyData = await historyResponse.json();
            const accountChats = Array.isArray(historyData.chats) ? historyData.chats.filter((item: any) => item && typeof item.id === 'string' && typeof item.title === 'string').slice(0, 50) as ChatHistoryItem[] : [];
            setChatHistory(accountChats);
            try { localStorage.setItem("leo_chat_sessions", JSON.stringify(accountChats)); } catch {}
          }
        }
        const r = await fetch(`/api/chat?session_id=${sid}`, {
          headers: session
            ? { Authorization: `Bearer ${session.access_token}` }
            : {},
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Your conversation could not be loaded.");
        const serverMessages = Array.isArray(d.messages) ? d.messages as Msg[] : [];
        const restoredCard = [...serverMessages].reverse().find(item => item.integrationCard?.project?.id)?.integrationCard;
        if (restoredCard?.project?.id && /^[0-9a-f-]{36}$/i.test(restoredCard.project.id)) { setWorkProject({ id: restoredCard.project.id, name: restoredCard.project.name }); setWorkspaceMode('work'); }
        if (d.projectContext?.projectId && /^[0-9a-f-]{36}$/i.test(d.projectContext.projectId)) { setWorkProject({ id: d.projectContext.projectId, name: d.projectContext.projectName || 'Current project' }); setWorkspaceMode('work'); }
        if (serverMessages.length) setMessages(serverMessages);
        else {
          try {
            const local = localStorage.getItem(`leo_chat_${sid}`);
            const parsed = local ? JSON.parse(local) : null;
            setMessages(Array.isArray(parsed) ? parsed : []);
          } catch { setMessages([]); }
        }
        try {
          const workforceResponse = await fetch(`/api/chat/workforce?session_id=${encodeURIComponent(sid)}`, { cache: 'no-store' });
          const workforceData = await workforceResponse.json().catch(() => ({}));
          const savedTeams = Array.isArray(workforceData.teams) ? workforceData.teams : [];
          if (workforceResponse.ok && savedTeams.length) {
            setMessages(current => [...current, ...savedTeams.map((team: NonNullable<Msg['workforceCard']>) => ({
              role: 'assistant' as const, content: '', workforceCard: team,
            }))]);
          }
        } catch { /* Saved team cards can be restored on the next conversation refresh. */ }
        const oauthReturn = Boolean(new URLSearchParams(window.location.search).get('oauth'));
        if (oauthReturn || serverMessages.some((item: Msg) => Boolean(item.integrationCard))) {
          try {
            const cardProjectId = [...serverMessages].reverse().find((item: Msg) => item.integrationCard?.project?.id)?.integrationCard?.project?.id;
            const statusResponse = await fetch(`/api/integrations/chat-status${cardProjectId ? `?project_id=${encodeURIComponent(cardProjectId)}` : ''}`, { cache: 'no-store' });
            const statusData = await statusResponse.json();
            if (statusResponse.ok) setMessages(current => current.map(item => item.integrationCard
              ? { ...item, integrationCard: statusData.needsConnectionCard === true || oauthReturn || Boolean(item.integrationCard.deploymentResult) ? { ...(statusData as IntegrationCardData), needsConnectionCard: true, ...(item.integrationCard.deploymentResult ? { deploymentResult: item.integrationCard.deploymentResult } : {}) } : null }
              : item));
          } catch { /* The user can refresh the in-chat provider card if the status check is temporarily unavailable. */ }
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('oauth'); cleanUrl.searchParams.delete('provider');
          window.history.replaceState({}, '', cleanUrl.toString());
        }
        setPlan(d.plan || null);
        if (d.profile?.full_name)
          setWelcomeName(d.profile.full_name.split(/\s+/)[0]);
      } catch {
        try {
          const local = localStorage.getItem(`leo_chat_${sid}`);
          const parsed = local ? JSON.parse(local) : null;
          if (Array.isArray(parsed)) setMessages(parsed);
          else setError("Your account conversation could not be reached and no local copy is available.");
        } catch { setError("Your conversation could not be restored."); }
      }
    })();
    (async () => {
      try {
        const t = await token();
        const response = await fetch('/api/models', { headers: t ? { Authorization: `Bearer ${t}` } : {}, cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Models could not be loaded.');
        const available = Array.isArray(data.models) ? data.models as ModelOption[] : [];
        setModelOptions(available);
        if (!available.some((item) => item.id === selectedModel)) setSelectedModel('auto');
      } catch (cause) { setModelLoadError(cause instanceof Error ? cause.message : 'Models could not be loaded.'); }
    })();
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node))
        setMenu(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => {
    if (!full || !sidRef.current || messages.length === 0) return;
    const firstUser = messages.find((message) => message.role === "user")?.content || "New chat";
    const item: ChatHistoryItem = { id: sidRef.current, title: firstUser.slice(0, 54), updatedAt: Date.now() };
    setChatHistory((current) => {
      const next = [item, ...current.filter((chat) => chat.id !== item.id)].slice(0, 30);
      try { localStorage.setItem("leo_chat_sessions", JSON.stringify(next)); } catch {}
      return next;
    });
    try { localStorage.setItem(`leo_chat_${sidRef.current}`, JSON.stringify(messages)); } catch {}
  }, [messages, full]);

  async function startNewChat() {
    for (const image of pendingImages) void deleteChatImageAsset(image.assetId).catch(() => {});
    const sid = crypto.randomUUID();
    sidRef.current = sid;
    setActiveChatId(sid);
    localStorage.setItem("leo_chat_id", sid);
    setMessages([]);
    setWorkProject(null);
    setWorkManifest(null);
    setProjectResources(null);
    setProjectChecklist(null);
    setWorkspaceCollectionError("");
    setWorkspaceCollectionBusy(false);
    setWorkspaceFileContent("");
    setEditingWorkspaceFile("");
    setWorkspaceFileDirty(false);
    setWorkspaceRevisions([]);
    setPreviewUpdateAvailable(false);
    setSelectedPreviewElement(null);
    setInput("");
    // A new conversation must not inherit an explicit project selection from
    // the previous URL. Project selection is restored only by an explicit
    // project URL or by the saved conversation's own session metadata.
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.delete("project_id");
    nextUrl.searchParams.delete("projectId");
    nextUrl.searchParams.delete("project_name");
    nextUrl.searchParams.delete("projectName");
    window.history.replaceState({}, "", nextUrl.pathname + nextUrl.search + nextUrl.hash);
    setWorkspacePanelView("preview");
    setMobileWorkspaceTab("chat");
    setPendingImages([]);
    setPendingDocuments([]);
    setReplacingImageId(null);
    setSelectedTool(null);
    setSelectedAgent(null);
    chatPinnedToBottom.current = true;
    setShowJumpToLatest(false);
    setError("");
    setMemoryOpen(false);
  }

  async function token() {
    const s = getBrowserSupabase();
    return s
      ? (await s.auth.getSession()).data.session?.access_token || ""
      : "";
  }
  async function refreshPlanQuota(accessToken?: string) {
    try {
      const access = accessToken ?? await token();
      if (!access) return;
      const response = await fetch('/api/chat/quota', { headers: { Authorization: `Bearer ${access}` }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setPlanQuotaLock(data.reached === true ? data : null);
    } catch { /* The server remains authoritative if the quota status refresh is temporarily unavailable. */ }
  }
  useEffect(() => {
    if (!planQuotaLock?.reached || !planQuotaLock.resetsAt) return;
    const resetAt = Date.parse(planQuotaLock.resetsAt);
    if (!Number.isFinite(resetAt)) return;
    const delay = Math.max(1000, resetAt - Date.now() + 1000);
    const timer = window.setTimeout(() => { void refreshPlanQuota(); }, Math.min(delay, 2_147_000_000));
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planQuotaLock?.reached, planQuotaLock?.resetsAt]);
  async function saveProjectChecklist(title: string, items: BramChecklistItem[]) {
    if (!workProject?.id) return;
    setWorkspaceCollectionBusy(true);
    setWorkspaceCollectionError("");
    try {
      const accessToken = await token();
      const response = await fetch("/api/bram/workspace", {
        method: "PUT", headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ project_id: workProject.id, title, items }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Checklist state could not be saved.");
      setProjectChecklist(current => current?.projectId === workProject.id
        ? { projectId: workProject.id, checklist: { title: data.checklist.title, items: data.checklist.items } }
        : current);
    } catch (cause) {
      setWorkspaceCollectionError(cause instanceof Error ? cause.message : "Checklist state could not be saved.");
    } finally { setWorkspaceCollectionBusy(false); }
  }

  async function saveProjectResource(citation: ChatCitation) {
    if (!workProject?.id) return;
    setSavingResourceUrl(citation.url);
    setWorkspaceCollectionError("");
    try {
      const accessToken = await token();
      const response = await fetch("/api/bram/workspace", {
        method: "POST", headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ project_id: workProject.id, title: citation.title || citation.url, url: citation.url, source_type: "research" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Research source could not be saved.");
      setProjectResources(current => current?.projectId === workProject.id
        ? { projectId: workProject.id, items: [data.resource as BramProjectResource, ...current.items.filter(item => item.url !== citation.url)].slice(0, 100) }
        : current);
    } catch (cause) {
      setWorkspaceCollectionError(cause instanceof Error ? cause.message : "Research source could not be saved.");
    } finally { setSavingResourceUrl(""); }
  }

  async function requestBrowserLocation() {
    if (!navigator.geolocation) { setLocationPermissionStatus("unavailable"); return; }
    setLocationPermissionStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      position => {
        setLocalLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy });
        setLocationPermissionStatus("granted");
      },
      error => setLocationPermissionStatus(error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
    );
  }


  async function openSavedChat(chat: ChatHistoryItem) {
    setWorkProject(null);
    setWorkManifest(null);
    setProjectResources(null);
    setProjectChecklist(null);
    setWorkspaceCollectionError("");
    setWorkspaceFileContent("");
    setEditingWorkspaceFile("");
    setSelectedPreviewElement(null);
    sidRef.current = chat.id;
    setActiveChatId(chat.id);
    chatPinnedToBottom.current = true;
    setShowJumpToLatest(false);
    localStorage.setItem("leo_chat_id", chat.id);
    setError("");
    setMemoryOpen(false);
    try {
      const t = await token();
      if (t) {
        const response = await fetch(`/api/chat?session_id=${encodeURIComponent(chat.id)}`, {
          headers: { Authorization: `Bearer ${t}` }, cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This conversation could not be restored from your account.");
        const restoredCardProject = Array.isArray(data.messages)
          ? [...data.messages].reverse().find((item: Msg) => item.integrationCard?.project?.id)?.integrationCard?.project
          : null;
        const savedProjectId = data.projectContext?.projectId || restoredCardProject?.id;
        const savedProject = typeof savedProjectId === "string" && /^[0-9a-f-]{36}$/i.test(savedProjectId)
          ? { id: savedProjectId, name: data.projectContext?.projectName || restoredCardProject?.name || "Current project" }
          : null;
        setWorkProject(savedProject);
        setWorkManifest(null);
        setProjectResources(null);
        setProjectChecklist(null);
        if (savedProject) setWorkspaceMode("work");
        if (Array.isArray(data.messages) && data.messages.length) {
          setMessages(data.messages);
          try { localStorage.setItem(`leo_chat_${chat.id}`, JSON.stringify(data.messages)); } catch {}
          return;
        }
      }
      const local = localStorage.getItem(`leo_chat_${chat.id}`);
      if (local) {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed)) { setMessages(parsed); return; }
      }
      setMessages([]);
    } catch (cause) {
      const local = localStorage.getItem(`leo_chat_${chat.id}`);
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed)) { setMessages(parsed); setError("Showing this device's saved copy. Account sync could not be refreshed."); return; }
        } catch { /* fall through to the restore error */ }
      }
      setMessages([]);
      setError(cause instanceof Error ? cause.message : "This chat could not be restored.");
    }
  }

  async function loadMemories() {
    setMemoryBusy(true);
    try {
      const t = await token();
      const response = await fetch("/api/memory", { headers: t ? { Authorization: `Bearer ${t}` } : {}, cache: "no-store" });
      const data = await response.json();
      setMemories(Array.isArray(data.memories) ? data.memories : []);
      setMemoryAutoCapture(data.auto_capture_enabled === true);
    } catch { setMemories([]); }
    finally { setMemoryBusy(false); }
  }

  async function addMemory() {
    if (!memoryDraft.trim()) return;
    setMemoryBusy(true);
    try {
      const t = await token();
      const response = await fetch("/api/memory", { method: "POST", headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify({ memory: memoryDraft.trim(), source: "user" }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save memory");
      setMemoryDraft("");
      await loadMemories();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save memory"); }
    finally { setMemoryBusy(false); }
  }

  async function toggleMemoryAutoCapture() {
    setMemoryBusy(true);
    try {
      const t = await token();
      const next = !memoryAutoCapture;
      const response = await fetch("/api/memory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({ auto_capture_enabled: next }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Memory preference could not be updated.");
      setMemoryAutoCapture(data.auto_capture_enabled === true);
    } catch (e) { setError(e instanceof Error ? e.message : "Memory preference could not be updated."); }
    finally { setMemoryBusy(false); }
  }

  async function saveMemoryEdit(id: string) {
    if (!editingMemoryDraft.trim()) return;
    setMemoryBusy(true);
    try {
      const t = await token();
      const response = await fetch("/api/memory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({ id, memory: editingMemoryDraft.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Memory could not be updated.");
      setMemories(current => current.map(item => item.id === id ? data.memory : item));
      setEditingMemoryId(null);
      setEditingMemoryDraft("");
    } catch (e) { setError(e instanceof Error ? e.message : "Memory could not be updated."); }
    finally { setMemoryBusy(false); }
  }

  async function deleteMemory(id: string) {
    const t = await token();
    const response = await fetch(`/api/memory?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: t ? { Authorization: `Bearer ${t}` } : {} });
    if (response.ok) setMemories((current) => current.filter((memory) => memory.id !== id));
  }

  async function remoteRequest(url: string, init: RequestInit = {}) {
    const t = await token();
    const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(init.headers || {}) }, cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Remote device service request failed.");
    return data;
  }

  async function loadRemotePairings() {
    try {
      const data = await remoteRequest("/api/remote/pairings");
      const pairings = Array.isArray(data.pairings) ? data.pairings as RemotePairing[] : [];
      setRemotePairings(pairings);
      if (remoteSessionId && !pairings.some((item) => item.id === remoteSessionId && item.status === "paired")) {
        setRemoteSessionId(""); setRemoteEvents([]); setRemoteCursor(0);
      }
    } catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Could not load paired devices."); }
  }

  async function createRemotePairing() {
    setRemoteBusy(true); setRemoteStatus("");
    try {
      const data = await remoteRequest("/api/remote/pairings", { method: "POST", body: JSON.stringify({ deviceName: `${navigator.platform || "Browser"} · Bram` }) });
      setRemoteCode(String(data.pairing?.code || ""));
      setRemoteStatus("Code created. On your other device, sign in to the same Bram account and enter this code within five minutes.");
      await loadRemotePairings();
    } catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Could not create a pairing code."); }
    finally { setRemoteBusy(false); }
  }

  async function claimRemotePairing(event?: FormEvent) {
    event?.preventDefault(); setRemoteBusy(true); setRemoteStatus("");
    try {
      const data = await remoteRequest("/api/remote/pairings/claim", { method: "POST", body: JSON.stringify({ code: remoteClaimCode, deviceName: `${navigator.platform || "Browser"} · Bram` }) });
      const id = String(data.pairing?.id || "");
      setRemoteClaimCode(""); setRemoteSessionId(id); setRemoteEvents([]); setRemoteCursor(0);
      setRemoteStatus("Device paired. Keep this panel open on both devices to exchange remote workspace messages.");
      await loadRemotePairings();
    } catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Pairing failed."); }
    finally { setRemoteBusy(false); }
  }

  async function revokeRemotePairing(id: string) {
    try { await remoteRequest(`/api/remote/pairings?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (remoteSessionId === id) { setRemoteSessionId(""); setRemoteEvents([]); setRemoteCursor(0); } await loadRemotePairings(); setRemoteStatus("Device disconnected."); }
    catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Could not disconnect device."); }
  }

  async function shareCurrentChat() {
    if (!remoteSessionId) return;
    setRemoteBusy(true); setRemoteStatus("");
    try {
      const title = messages.find((message) => message.role === "user")?.content.slice(0, 54) || "Shared Bram chat";
      const data = await remoteRequest(`/api/remote/sessions/${encodeURIComponent(remoteSessionId)}/events`, { method: "POST", body: JSON.stringify({ type: "chat.open", deviceId: getRemoteDeviceId(), payload: { sessionId: sidRef.current, title } }) });
      if (data.event) { const item = data.event as RemoteEvent; setRemoteEvents((current) => current.some((e) => e.id === item.id) ? current : [...current, item].slice(-80)); setRemoteCursor((cursor) => Math.max(cursor, item.id)); }
      setRemoteStatus("Current chat handoff sent. On your other device, choose Open shared chat in the relay.");
    } catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Could not share this chat."); }
    finally { setRemoteBusy(false); }
  }

  async function sendRemoteMessage(event?: FormEvent) {
    event?.preventDefault();
    const text = remoteMessage.trim(); if (!text || !remoteSessionId) return;
    setRemoteBusy(true);
    try {
      const data = await remoteRequest(`/api/remote/sessions/${encodeURIComponent(remoteSessionId)}/events`, { method: "POST", body: JSON.stringify({ type: "message", deviceId: getRemoteDeviceId(), payload: { text } }) });
      if (data.event) { const item = data.event as RemoteEvent; setRemoteEvents((current) => current.some((e) => e.id === item.id) ? current : [...current, item].slice(-80)); setRemoteCursor((cursor) => Math.max(cursor, item.id)); }
      setRemoteMessage("");
    } catch (e) { setRemoteStatus(e instanceof Error ? e.message : "Message could not be sent."); }
    finally { setRemoteBusy(false); }
  }

  useEffect(() => {
    if (!remoteOpen) return;
    const initial = window.setTimeout(() => { void loadRemotePairings(); }, 0);
    const timer = window.setInterval(() => { void loadRemotePairings(); }, 3000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
    // loadRemotePairings intentionally reads the latest session ID for each polling tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteOpen]);

  useEffect(() => {
    if (!remoteOpen || !remoteSessionId) return;
    let cancelled = false;
    const controller = new AbortController();
    const connect = async () => {
      let cursor = remoteCursor;
      while (!cancelled) {
        try {
          const t = await token();
          const response = await fetch(`/api/remote/sessions/${encodeURIComponent(remoteSessionId)}/events?stream=1&after=${cursor}`, { headers: t ? { Authorization: `Bearer ${t}`, Accept: "text/event-stream" } : { Accept: "text/event-stream" }, cache: "no-store", signal: controller.signal });
          if (!response.ok || !response.body) { const data = await response.json().catch(() => ({})); throw new Error(data.error || "Remote connection could not be opened."); }
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (!cancelled) {
            const part = await reader.read();
            if (part.done) break;
            buffer += decoder.decode(part.value, { stream: true });
            const frames = buffer.split("\n\n"); buffer = frames.pop() || "";
            for (const frame of frames) {
              const line = frame.split("\n").find((value) => value.startsWith("data: "));
              if (!line) continue;
              try {
                const value = JSON.parse(line.slice(6)) as { event?: RemoteEvent; error?: string; cursor?: number };
                if (value.event) {
                  const item = value.event;
                  cursor = Math.max(cursor, Number(item.id) || cursor);
                  setRemoteEvents((current) => current.some((existing) => existing.id === item.id) ? current : [...current, item].slice(-80));
                }
                if (value.error) setRemoteStatus(value.error);
              } catch { /* Ignore malformed or partial SSE frames. */ }
            }
          }
          setRemoteCursor((current) => Math.max(current, cursor));
        } catch (e) {
          if (cancelled || (e instanceof DOMException && e.name === "AbortError")) break;
          setRemoteStatus(e instanceof Error ? e.message : "Remote connection interrupted.");
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
        }
      }
    };
    void connect();
    return () => { cancelled = true; controller.abort(); };
  }, [remoteOpen, remoteSessionId, remoteCursor]);

  function toggleMessageSpeech(messageIndex: number, content: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechPlaybackError("Audio playback is not supported by this browser.");
      return;
    }
    const synthesis = window.speechSynthesis;
    if (speakingMessageIndex === messageIndex) {
      synthesis.cancel();
      setSpeakingMessageIndex(null);
      setSpeechPlaybackError("");
      return;
    }
    synthesis.cancel();
    const plainText = content
      .replace(/```[\s\S]*?```/g, " Code block omitted. ")
      .replace(/!?\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s*/gm, "")
      .replace(/[>*_~`]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!plainText) {
      setSpeechPlaybackError("There is no readable text in this response.");
      return;
    }
    const chunks: string[] = [];
    let remaining = plainText;
    while (remaining.length) {
      if (remaining.length <= 180) { chunks.push(remaining); break; }
      let splitAt = remaining.lastIndexOf(" ", 180);
      if (splitAt < 80) splitAt = 180;
      chunks.push(remaining.slice(0, splitAt).trim());
      remaining = remaining.slice(splitAt).trim();
    }
    const voices = synthesis.getVoices();
    const voice = voices.find(item => /^en-NG$/i.test(item.lang))
      || voices.find(item => /^en-(GB|US)/i.test(item.lang))
      || voices.find(item => /^en/i.test(item.lang));
    let cursor = 0;
    setSpeakingMessageIndex(messageIndex);
    setSpeechPlaybackError("");
    const speakNext = () => {
      if (cursor >= chunks.length) {
        setSpeakingMessageIndex(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[cursor]);
      utterance.lang = voice?.lang || "en-NG";
      utterance.rate = 0.96;
      utterance.pitch = 1;
      if (voice) utterance.voice = voice;
      utterance.onend = () => { cursor += 1; speakNext(); };
      utterance.onerror = event => {
        setSpeakingMessageIndex(null);
        setSpeechPlaybackError(event.error === "canceled" || event.error === "interrupted"
          ? ""
          : "Your browser could not play this response. Check the device media volume and browser audio permissions.");
      };
      synthesis.speak(utterance);
      synthesis.resume();
    };
    speakNext();
  }

  async function send(text = input, mode: "normal" | "deep" | "tools" = "normal", attachedTool = selectedTool, attachedAgent = selectedAgent, forceWebSearch = false) {
    if ((!text.trim() && !pendingImages.length && !pendingDocuments.length) || loading || planQuotaLock?.reached) return;
    const rawNext = text.trim() || (pendingImages.length ? 'Please analyse the attached image(s) and describe what you can see.' : 'Please inspect the attached project files and tell me what you can help with.');
    const slashSkill = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\s+([\s\S]*))?$/i.exec(rawNext);
    const next = slashSkill ? 'Use the enabled Braverton skill "' + slashSkill[1] + '" for this task. First call load_skill with name "' + slashSkill[1] + '" and follow its instructions. If the skill is unavailable, say so clearly instead of pretending it was loaded.\n\n' + (slashSkill[2]?.trim() || 'Apply this skill to the current task.') : rawNext;
    const previewElementForRequest = selectedPreviewElement;
    const guestInformationalRequest = /\b(?:how do i|how can i|how to|what is|what are|explain|tell me about|steps to|can you explain)\b/i.test(next);
    const guestProtectedAction = !guestInformationalRequest && (/\b(?:build|create|start|save|deploy|publish|launch|connect|link|authorize|upload|edit|modify|write|implement|generate)\b.{0,100}\b(?:project|website|web\s?app|app|source|files?|preview|production|github|vercel|supabase|integrations?|code)\b/i.test(next) || /\b(?:new project|project workspace|live preview|production deployment)\b/i.test(next));
    if (isGuest && guestProtectedAction) {
      setInput("");
      setMessages(current => [...current, { role: "user", content: next }, { role: "assistant", content: "I can help you plan the work and explain the steps. Saving project files, creating live previews, deploying, and connecting integrations require a free Braverton account. Sign in free to unlock those workspace actions." }]);
      setSignInPromptOpen(true);
      return;
    }
    if (isGuest && guestTrialRemaining <= 0) { setSignInPromptOpen(true); return; }
    const attachedDocuments = pendingDocuments;
    const attachedImages = pendingImages;
    const requestedMode = effort === "deep" && mode === "normal" ? "deep" : mode;
    const effectiveMode = attachedTool || attachedAgent?.allowed_tools.length ? "tools" : requestedMode;
    if (!navigator.onLine) {
      const draft: OfflineDraft = { text: next, mode: effectiveMode, ...(attachedTool ? { selectedToolName: attachedTool.name } : {}), ...(attachedAgent ? { selectedAgentId: attachedAgent.id } : {}), savedAt: new Date().toISOString() };
      try {
        window.localStorage.setItem(OFFLINE_DRAFT_KEY, JSON.stringify(draft));
        setOfflineDraft(draft);
        setInput("");
        setMenu(false);
        setError("You are offline. Your prompt is saved on this device and has not been sent to Bram.");
      } catch {
        setError("You are offline and this browser could not save the prompt locally. Copy it before leaving this page.");
      }
      return;
    }
    setInput("");
    setSelectedPreviewElement(null);
    setMenu(false);
    chatPinnedToBottom.current = true;
    setShowJumpToLatest(false);
    setMessages((m) => {
      const last = m[m.length - 1];
      if (last?.role === "user" && last.content === next) return m;
      return [...m, { role: "user", content: next, ...(attachedDocuments.length ? { documents: attachedDocuments } : {}), ...(attachedImages.length ? { images: attachedImages } : {}), ...((attachedTool || attachedAgent) ? { selectedToolLabel: attachedTool?.name || attachedAgent?.name } : {}) }];
    });
    setSelectedTool(null);
    setSelectedAgent(null);
    partialResponseRef.current = "";
    setActivityLabel("Thinking");
    setToolActivityEvents([]);
    setToolActivitySince(new Date().toISOString());
    setFailedChatPrompt("");
    setLoading(true);
    setError("");
    try {
      const t = await token();
      const imageIntent = /\b(generate|create|make|draw|design|render)\b.{0,60}\b(image|picture|illustration|visual|banner|logo|mockup|graphic|poster|icon|artwork)\b/i.test(next) || /\b(?:image|banner|logo|mockup|graphic|poster|icon|illustration)\b.{0,50}\b(?:design|create|generate|make|draw|render)\b/i.test(next);
      const memoryIntent = /^(?:please\s+)?(?:what do you remember|what have you saved|show my saved memories|list my memories|forget\s+.+|(?:remember(?:\s+that)?|save this|keep in mind)\s+.+)\??$/i.test(next.trim());
      const metricsIntent = /\b(?:how many|total|count|number of|show|check|get|what is|what are|what's)\b.{0,80}\b(?:users|user count|sign[- ]?ups|projects|deployments|subscriptions|tokens|token usage|ai requests|cache hits|cache rate|cache hit rate|errors|error count)\b/i.test(next) || /\b(?:platform|braverton)\b.{0,60}\b(?:stats|metrics|growth|growing|user count|token usage|sign[- ]?ups|cache hit|ai usage|error count)\b/i.test(next) || /\b(?:token usage|cache hit rate|AI usage|error count|user growth|sign[- ]?ups)\b/i.test(next);
      const repositoryIntent = /\b(github|git\s?hub|repository|repo)\b/i.test(next);
      const teamCreationIntent = /\b(?:create|build|assemble|form|put together|set up)\b.{0,100}\b(?:team|group|crew|squad|specialists|bots|agents|teammates|workforce)\b|\b(?:i need|i want|give me)\b.{0,80}\b(?:a team|a group|specialists|multiple agents|bots working together)\b/i.test(next);
      const mentionsWholeWorkforce = /(?:@team\b|\b(?:the whole team|whole team|everyone|all (?:the )?(?:specialists|agents|teammates)|the entire team)\b)/i.test(next);
      const buildIntent = /\b(?:build|create|make|develop|generate|implement|write|edit|update|modify|fix|repair)\b.{0,120}\b(?:website|web\s?app|web\s?site|app|application|site|platform|dashboard|game|landing\s?page|online\s?store|marketplace|code|file|page|component|route|source|project)\b/i.test(next);
      const activeWorkforce = [...messages].reverse().find(item => item.workforceCard)?.workforceCard;
        const mentionMatch = next.match(/(?:^|\s)@([a-z0-9_-]+)/i);
        const mentionText = mentionMatch?.[1] || '';
        const mentionAt = mentionMatch ? (mentionMatch.index || 0) + mentionMatch[0].lastIndexOf('@') : -1;
        const mentionRemainder = mentionAt >= 0 ? next.slice(mentionAt + 1) : '';
       const mentionedAgent = activeWorkforce?.agents
         .slice()
         .sort((left, right) => right.name.length - left.name.length)
         .find(agent => {
           const mentionName = agent.name.toLowerCase().replace(/[^a-z0-9_-]/g, '');
           const candidate = mentionRemainder.slice(0, mentionName.length);
           const nextCharacter = mentionRemainder[mentionName.length] || '';
           return Boolean(mentionText && mentionName && candidate.toLowerCase() === mentionName &&
             (mentionRemainder.length === mentionName.length || !/[a-z0-9_-]/i.test(nextCharacter) || /[A-Z]/.test(nextCharacter)));
         });
       const mentionedWorkforceAgents = mentionedAgent ? [mentionedAgent] : [];
      const teamRunIntent = Boolean(activeWorkforce && (mentionedWorkforceAgents.length > 0 || mentionsWholeWorkforce || /\b(?:ask|tell|direct|assign|have)\b.{0,40}\b(?:the team|the specialists|the agents)\b/i.test(next)));
      const teamRunAgentIds = activeWorkforce && !mentionsWholeWorkforce && mentionedWorkforceAgents.length
        ? mentionedWorkforceAgents.map(agent => agent.id)
        : activeWorkforce?.agents.map(agent => agent.id) || [];
      const addSpecialistIntent = Boolean(activeWorkforce && /\b(?:add|bring in|include)\b.{0,60}\b(?:specialist|agent|member|teammate|strategist|designer|researcher|developer|analyst|writer)\b/i.test(next));
      const lowerNext = next.toLowerCase();
      const specialistToRemove = activeWorkforce?.agents.find(agent => {
        const name = agent.name.toLowerCase();
        return lowerNext.includes(`remove ${name}`) || lowerNext.includes(`remove @${name}`)
          || lowerNext.includes(`drop ${name}`) || lowerNext.includes(`drop @${name}`);
      });
      const teamMembershipAction = Boolean(activeWorkforce && (addSpecialistIntent || specialistToRemove));
      const inspectionIntent = /\b(?:check|inspect|review|audit|test|verify|diagnose|debug|investigate|examine)\b/i.test(next);
       const shouldStream = (selectedModel === "auto" || selectedModel === "bram_lite") && !isGuest && workspaceMode !== "work" && !workProject && !selectedPreviewElement && effectiveMode === "normal" && !attachedTool && !attachedAgent && !buildIntent && !imageIntent && !memoryIntent && !metricsIntent && !repositoryIntent && !inspectionIntent && !forceWebSearch && !attachedDocuments.length && !isCurrentResearchRequest(next) && !teamCreationIntent && !teamRunIntent && !teamMembershipAction;
      if (shouldStream) {
        const aborter = new AbortController();
        chatAbortController.current = aborter;
        setMessages((current) => [...current, { role: "assistant", content: "" }]);
        const response = await fetch("/api/chat/stream", {
          method: "POST",
          signal: aborter.signal,
          headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
          body: JSON.stringify({ session_id: sidRef.current, message: next, design_preset: designPreset, ...(attachedImages.length ? { image_asset_ids: attachedImages.map(image => image.assetId) } : {}), ...(selectedModel !== 'auto' ? { model: selectedModel } : {}), local_context: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", local_datetime: new Date().toString(), ...(localContextEnabled && localLocation ? { location: localLocation } : {}) } }),
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          if (failure.code === 'PLAN_LIMIT_REACHED') setPlanQuotaLock({ ...failure, reached: true });
          throw new Error(failure.message || failure.error || "Bram could not complete the response. Your message is still here; try again in this conversation.");
        }
        if (!response.body) throw new Error("The streaming response was empty.");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedText = "";
        let receivedDone = false;
        const consumeFrame = (frame: string) => {
          const line = frame.split(/\r?\n/).find((part) => part.startsWith("data: "));
          if (!line) return;
          const event = JSON.parse(line.slice(6)) as { type?: string; text?: string; error?: string; message?: string };
          if (event.type === "delta" && typeof event.text === "string") {
            streamedText += event.text;
            partialResponseRef.current = streamedText;
            setMessages((current) => current.map((item, index) => index === current.length - 1 ? { ...item, content: streamedText } : item));
          } else if (event.type === "error") {
            throw new Error(event.message || event.error || "Bram could not complete the response.");
          } else if (event.type === "done") {
            receivedDone = true;
          }
        };
        let readerDone = false;
        while (!readerDone && !receivedDone) {
          const { value, done } = await reader.read();
          readerDone = done;
          buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || "";
          for (const frame of frames) consumeFrame(frame);
        }
        if (!receivedDone && buffer.trim()) consumeFrame(buffer);
        if (!aborter.signal.aborted && !receivedDone) {
          throw new Error("Bram's response stream ended before completion. Please retry.");
        }
        if (!streamedText.trim() && !aborter.signal.aborted) throw new Error("Bram returned an empty response.");
      } else {
        const retryStorageKey = `bram:retry:${sidRef.current}`;
        let retryRequestId = crypto.randomUUID();
        try {
          const previousRetry = JSON.parse(sessionStorage.getItem(retryStorageKey) || 'null') as { message?: unknown; request_id?: unknown } | null;
          if (previousRetry?.message === next && typeof previousRetry.request_id === 'string') retryRequestId = previousRetry.request_id;
          else sessionStorage.removeItem(retryStorageKey);
        } catch { /* A fresh request ID is safe when session storage is unavailable. */ }
        try { sessionStorage.setItem(retryStorageKey, JSON.stringify({ message: next, request_id: retryRequestId })); } catch { /* The server still accepts request IDs from the request body. */ }
        if (teamMembershipAction && activeWorkforce) {
          const action = specialistToRemove ? "remove_agent" : "add_agent";
          const response = await fetch("/api/chat/workforce", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
            body: JSON.stringify({
              action,
              session_id: sidRef.current,
              team_id: activeWorkforce.id,
              ...(specialistToRemove ? { agent_id: specialistToRemove.id } : { message: next }),
            }),
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data.team) throw new Error(data.error || "The team membership could not be updated.");
          setMessages(current => current.map(item => item.workforceCard?.id === activeWorkforce.id ? {
            ...item,
            content: typeof data.message === "string" ? data.message : action === "add_agent"
              ? `Added ${data.agent?.name || "a new specialist"} to ${activeWorkforce.name}.`
              : `Removed ${specialistToRemove?.name || "the specialist"} from ${activeWorkforce.name}.`,
            workforceCard: { ...item.workforceCard, agents: data.team.agents },
          } : item));
          return;
        }
        if (teamCreationIntent || teamRunIntent) {
          let targetTeam = activeWorkforce;
          if (teamCreationIntent) {
            const workforceResponse = await fetch("/api/chat/workforce", {
              method: "POST",
              headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
              body: JSON.stringify({ session_id: sidRef.current, message: next }),
            });
            const workforceData = await workforceResponse.json().catch(() => ({}));
            if (!workforceResponse.ok || !workforceData.team) {
              throw new Error(workforceData.error || "Bram could not create the requested team.");
            }
            if (typeof workforceData.team.id !== "string" || !workforceData.team.id) {
              throw new Error("Bram created a team response without a valid team ID.");
            }
            const createdTeam = { ...workforceData.team, id: workforceData.team.id } as NonNullable<Msg["workforceCard"]>;
            targetTeam = createdTeam;
            setMessages(current => [...current, {
              role: "assistant",
              content: typeof workforceData.message === "string" ? workforceData.message : "Your team has been created. Bram is assigning its first task.",
              workforceCard: { ...createdTeam, runStatus: "working", agents: createdTeam.agents.map(agent => ({ ...agent, status: "working" })) },
            }]);
          }
          if (!targetTeam) throw new Error("No saved specialist team is available in this conversation.");
          const targetTeamId = targetTeam.id;
          if (!teamCreationIntent) {
            setMessages(current => current.map(item => item.workforceCard?.id === targetTeamId ? {
              ...item,
              content: `Bram assigned a new task to ${teamRunAgentIds.length} specialist${teamRunAgentIds.length === 1 ? "" : "s"}.`,
              workforceCard: { ...item.workforceCard, runStatus: "working", agents: item.workforceCard.agents.map(agent => teamRunAgentIds.includes(agent.id) ? { ...agent, status: "working" } : agent) },
            } : item));
          }
          let keepPolling = true;
          const pollActivity = (async () => {
            while (keepPolling) {
              try {
                const activityResponse = await fetch(`/api/chat/workforce/${encodeURIComponent(targetTeamId)}/run`, {
                  headers: t ? { Authorization: `Bearer ${t}` } : {}, cache: "no-store",
                });
                const activity = await activityResponse.json().catch(() => ({}));
                if (activityResponse.ok) {
                  setMessages(current => current.map(item => item.workforceCard?.id === targetTeamId ? {
                    ...item,
                    workforceCard: {
                      ...item.workforceCard,
                      runStatus: activity.run?.status === "completed" ? "completed" : activity.run?.status === "failed" ? "failed" : activity.run?.status === "running" ? "working" : item.workforceCard.runStatus,
                      agents: Array.isArray(activity.agents) ? item.workforceCard.agents.map(agent => ({
                        ...agent,
                        status: activity.agents.find((live: { id: string; status: string }) => live.id === agent.id)?.status || agent.status,
                      })) : item.workforceCard.agents,
                      events: Array.isArray(activity.events) ? activity.events.slice(-5) : item.workforceCard.events,
                    },
                  } : item));
                  if (activity.run?.status === "completed" || activity.run?.status === "failed") break;
                }
              } catch { /* Polling is best-effort; the final POST response remains authoritative. */ }
              await new Promise(resolve => setTimeout(resolve, 1100));
            }
          })();
          try {
            const runResponse = await fetch(`/api/chat/workforce/${encodeURIComponent(targetTeamId)}/run`, {
              method: "POST",
              headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
              body: JSON.stringify(teamCreationIntent ? {} : { task: next, agent_ids: teamRunAgentIds, ...(mentionedAgent ? { respond_as_agent_id: mentionedAgent.id } : {}) }),
            });
            const runData = await runResponse.json().catch(() => ({}));
            if (!runResponse.ok) throw new Error(runData.error || "The team could not complete its task.");
            setMessages(current => current.map(item => item.workforceCard?.id === targetTeamId ? {
              ...item,
              content: typeof runData.summary === "string" ? runData.summary : "The team completed its work.",
              workforceCard: {
                ...item.workforceCard,
                runStatus: runData.status === "completed" ? "completed" : "failed",
                outputs: Array.isArray(runData.outputs) ? runData.outputs : [],
                agents: item.workforceCard.agents.map(agent => ({
                  ...agent,
                  status: Array.isArray(runData.outputs)
                    ? runData.outputs.find((output: { agent_id: string; status: string }) => output.agent_id === agent.id)?.status || agent.status
                    : agent.status,
                })),
              },
            } : item));
          } catch (runError) {
            const runMessage = runError instanceof Error ? runError.message : "The team could not complete its task.";
            setMessages(current => current.map(item => item.workforceCard?.id === targetTeamId ? {
              ...item, content: `The team could not complete this task: ${runMessage}`,
              workforceCard: { ...item.workforceCard, runStatus: "failed", agents: item.workforceCard.agents.map(agent => teamRunAgentIds.includes(agent.id) || teamCreationIntent ? { ...agent, status: "failed" } : agent) },
            } : item));
          } finally {
            keepPolling = false;
            await pollActivity;
          }
          return;
        }
        const activeGuestSessionId = isGuest ? (guestSessionId || crypto.randomUUID()) : "";
        if (isGuest && !guestSessionId) { setGuestSessionId(activeGuestSessionId); try { sessionStorage.setItem("braverton:guest-session", activeGuestSessionId); } catch {} }
        const chatRequestBody = { session_id: sidRef.current, message: next, design_preset: designPreset, workspace_context: !isGuest, ...(isGuest ? { guest_session_id: activeGuestSessionId } : {}), project_id: workProject?.id || null, ...(previewElementForRequest && workProject ? { selected_element: previewElementForRequest } : {}), mode: effectiveMode, request_id: retryRequestId, ...(attachedTool ? { tool_name: attachedTool.name } : {}), ...(attachedAgent ? { custom_agent_id: attachedAgent.id } : {}), ...(selectedModel !== 'auto' && selectedModel !== 'unavailable' ? { model: selectedModel } : {}), ...(forceWebSearch ? { web_search: true } : {}), ...(attachedDocuments.length ? { document_asset_ids: attachedDocuments.map(document => document.assetId) } : {}), ...(attachedImages.length ? { image_asset_ids: attachedImages.map(image => image.assetId) } : {}), local_context: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", local_datetime: new Date().toString(), ...(localContextEnabled && localLocation ? { location: localLocation } : {}) } };
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Braverton-Stream": "1", "Idempotency-Key": chatRequestBody.request_id, ...(t ? { Authorization: `Bearer ${t}` } : {}) },
          body: JSON.stringify(chatRequestBody),
        });
        let d: any = {};
        let responseParseError = "";
        const responseType = r.headers.get("content-type")?.toLowerCase() || "";
        if (responseType.includes("text/event-stream") || responseType.includes("ndjson")) {
          if (!r.body) throw new Error("Bram's response stream was empty. Please retry.");
          const reader = r.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let streamResult: Record<string, any> | null = null;
          let streamError = "";
          const acceptFrame = (raw: string, eventName = "") => {
            const trimmed = raw.trim();
            if (!trimmed || trimmed.startsWith(":")) return;
            let frame: Record<string, any>;
            try { frame = JSON.parse(trimmed); } catch { return; }
            const frameType = String(frame.type || eventName || "").toLowerCase();
            if (frameType === "progress" || eventName === "progress") {
              if (typeof frame.status === "string" && frame.status.trim()) setActivityLabel(frame.status);
              return;
            }
            if (frameType === "done" || frameType === "result" || eventName === "done" || eventName === "result") {
              streamResult = frame;
              const checkpointSaved = frame.checkpointSaved === true;
              if ((frame.previewReady === true || checkpointSaved) && typeof frame.projectId === "string" && /^[0-9a-f-]{36}$/i.test(frame.projectId)) {
                const projectName = typeof frame.projectContext?.projectName === "string" ? frame.projectContext.projectName : typeof frame.projectName === "string" ? frame.projectName : "New project";
                setWorkProject({ id: frame.projectId, name: projectName });
                setWorkspaceMode("work");
                setMobileWorkspaceTab(frame.previewReady === true ? "preview" : "chat");
                if (checkpointSaved && frame.previewReady !== true) setActivityLabel("Workspace checkpoint saved. Preview is still preparing...");
                setProjectChecklist({ projectId: frame.projectId, checklist: null });
                window.dispatchEvent(new CustomEvent("bram:workspace-saved", { detail: { projectId: frame.projectId, projectName, savedFiles: Array.isArray(frame.files) ? frame.files : [], savedAt: new Date().toISOString() } }));
                void (async () => {
                  const accessToken = await token();
                  const sourceResponse = await fetch(`/api/workspaces/${encodeURIComponent(frame.projectId)}/source`, {
                    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store",
                  });
                  const sourceData = await sourceResponse.json().catch(() => ({}));
                  if (sourceResponse.ok) setWorkManifest(sourceData.data || null);
                })().catch(() => setError("The project was saved, but Preview could not refresh its files."));
              }
            } else if (frameType === "error" || eventName === "error") {
              streamError = typeof frame.error === "string" ? frame.error : "Bram could not complete this request.";
              streamResult = frame;
            }
          };
          const consumeSseBlock = (block: string) => {
            let eventName = "";
            const dataLines: string[] = [];
            for (const line of block.split(/\r?\n/)) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
            }
            if (dataLines.length) acceptFrame(dataLines.join("\n"), eventName);
          };
          const consumeNdjsonLine = (line: string) => acceptFrame(line);
          const isSse = responseType.includes("text/event-stream");
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            if (isSse) {
              const blocks = buffer.split(/\r?\n\r?\n/);
              buffer = blocks.pop() || "";
              blocks.forEach(consumeSseBlock);
            } else {
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() || "";
              lines.forEach(consumeNdjsonLine);
            }
            if (streamResult) break;
          }
          buffer += decoder.decode();
          if (!streamResult && buffer.trim()) {
            if (isSse) consumeSseBlock(buffer);
            else consumeNdjsonLine(buffer);
          }
          if (!streamResult) {
            await reader.cancel().catch(() => undefined);
            throw new Error(streamError || "Bram's response stream ended before its completion event.");
          }
          d = streamResult;
          if (streamError) {
            d.error = typeof d.error === "string" ? d.error : streamError;
            d._httpStatus = typeof d._httpStatus === "number" && d._httpStatus >= 400 ? d._httpStatus : 500;
          }
          if (d.previewReady === true && typeof d.projectId === "string" && /^[0-9a-f-]{36}$/i.test(d.projectId)) {
            d.projectContext = d.projectContext && typeof d.projectContext === "object"
              ? d.projectContext
              : { projectId: d.projectId, projectName: typeof d.projectName === "string" ? d.projectName : "New project" };
            if (!Array.isArray(d.savedFiles) && Array.isArray(d.files)) d.savedFiles = d.files;
          }
          await reader.cancel().catch(() => undefined);
        } else {
          const parsedResponse = await readJsonResponse(r, "Bram is taking longer than expected. Please retry in a moment.");
          d = parsedResponse.data;
          responseParseError = parsedResponse.error || "";
        }
        if (responseParseError) throw new Error(responseParseError);
        const effectiveStatus = typeof d?._httpStatus === 'number' ? d._httpStatus : r.status;
        if (effectiveStatus >= 400) {
          if (d?.code === 'PLAN_LIMIT_REACHED') setPlanQuotaLock({ ...d, reached: true });
          const responseError = d?.message || d?.error || "Bram could not complete this request. Please retry.";
          const debugReason = typeof d?.debugReason === 'string' && d.debugReason.trim() ? `\n\nDebug reason: ${d.debugReason.trim()}` : '';
          throw new Error(`${responseError}${debugReason}`);
        }
        if (d?.fastQuotaExhausted === true) { setFastQuotaBannerVisible(true); setSelectedModel("bram_lite"); }
        if (d?.code === 'BRAM_REQUEST_ALREADY_COMPLETED' && d?.refresh_conversation === true) {
          try { sessionStorage.removeItem(retryStorageKey); } catch { /* Ignore unavailable session storage. */ }
          const refreshed = await fetch(`/api/chat?session_id=${encodeURIComponent(sidRef.current)}`, { headers: t ? { Authorization: `Bearer ${t}` } : {}, cache: 'no-store' });
          const refreshedData = await refreshed.json().catch(() => ({}));
          if (refreshed.ok && Array.isArray(refreshedData.messages)) setMessages(refreshedData.messages as Msg[]);
          setError('This request had already finished. Your conversation has been refreshed.');
          return;
        }
        if (d?.code === 'BRAM_REQUEST_IN_PROGRESS') throw new Error(d.error || 'This request is still processing. Wait a moment before retrying.');
        if (d.requiresAuth === true) { setGuestTrialRemaining(0); setSignInPromptOpen(true); setMessages(current => [...current, { role: "assistant", content: typeof d.reply === "string" ? d.reply : (d.message || "Sign in free to unlock project saving and live previews.") }]); setError(""); return; }
        if (!r.ok) {
          if (/github app|github integration|connect github|install.*github/i.test(String(d.error || ''))) {
            try {
              sessionStorage.setItem('bram:pending-oauth-request', JSON.stringify({
                session_id: chatRequestBody.session_id,
                message: chatRequestBody.message,
                ...(typeof chatRequestBody.project_id === 'string' ? { project_id: chatRequestBody.project_id } : {}),
                ...(chatRequestBody.workspace_context ? { workspace_context: true } : {}),
                ...(chatRequestBody.mode ? { mode: chatRequestBody.mode } : {}),
                ...(typeof chatRequestBody.tool_name === 'string' ? { tool_name: chatRequestBody.tool_name } : {}),
                ...(typeof chatRequestBody.request_id === 'string' ? { request_id: chatRequestBody.request_id } : {}),
              }));
            } catch { /* The user can still reconnect and retry manually. */ }
          }
          const debugReason = typeof d.debugReason === 'string' && d.debugReason.trim() ? `\n\nDebug reason: ${d.debugReason.trim()}` : '';
          throw new Error(`${d.error || "Bram could not respond just now. Your message remains in this conversation; try again shortly."}${debugReason}`);
        }
        if (isGuest && guestSessionId) {
          try { const key = "braverton:guest-trial:" + activeGuestSessionId; const used = Math.min(3, Math.max(0, Number(localStorage.getItem(key) || 0) || 0) + 1); localStorage.setItem(key, String(used)); setGuestTrialRemaining(Math.max(0, 3 - used)); if (used >= 3) setSignInPromptOpen(true); } catch { setGuestTrialRemaining(value => Math.max(0, value - 1)); }
        }
        try { sessionStorage.removeItem(retryStorageKey); } catch { /* Ignore unavailable session storage. */ }
        const citations = Array.isArray(d.citations) ? d.citations.filter((item: unknown): item is ChatCitation => {
          if (!item || typeof item !== 'object' || typeof (item as ChatCitation).url !== 'string') return false;
          try {
            const url = new URL((item as ChatCitation).url);
            return url.protocol === 'https:' && !url.username && !url.password;
          } catch {
            return false;
          }
        }) : [];
        const incomingIntegrationCard = d.integrationCard && d.integrationCard.needsConnectionCard === true ? d.integrationCard as IntegrationCardData : null;
        setMessages(current => {
          const hasCard = current.some(item => Boolean(item.integrationCard));
          const updated = incomingIntegrationCard && hasCard
            ? current.map(item => item.integrationCard ? { ...item, integrationCard: incomingIntegrationCard } : item)
            : current;
          return [...updated, { role: "assistant", content: d.reply, ...(typeof d.image === "string" ? { image: d.image } : {}), ...(typeof d.assetId === "string" ? { assetId: d.assetId } : {}), ...(Array.isArray(d.generatedImages) ? { generatedImages: d.generatedImages.filter((item: any) => typeof item?.image === "string" && typeof item?.assetId === "string") } : {}), ...(citations.length ? { citations } : {}), ...(incomingIntegrationCard && !hasCard ? { integrationCard: incomingIntegrationCard } : {}) }];
        });
        if (d.integrationCard?.project?.id && /^[0-9a-f-]{36}$/i.test(d.integrationCard.project.id)) { setWorkProject({ id: d.integrationCard.project.id, name: d.integrationCard.project.name || "Current project" }); setWorkspaceMode("work"); }
        if (d.projectContext && typeof d.projectContext.projectId === "string" && /^[0-9a-f-]{36}$/i.test(d.projectContext.projectId)) {
          const boundProject = { id: d.projectContext.projectId, name: typeof d.projectContext.projectName === "string" ? d.projectContext.projectName : "New project" };
          setWorkProject(boundProject);
          setWorkspaceMode("work");
          setMobileWorkspaceTab("preview");
          setProjectChecklist({ projectId: boundProject.id, checklist: null });
          window.dispatchEvent(new CustomEvent("bram:workspace-saved", { detail: { projectId: boundProject.id, projectName: boundProject.name, savedFiles: Array.isArray(d.savedFiles) ? d.savedFiles : [], savedAt: new Date().toISOString() } }));
          setProjectResources({ projectId: boundProject.id, items: [] });
          const nextUrl = new URL(window.location.pathname + window.location.search, window.location.origin);
          nextUrl.searchParams.set("project_id", boundProject.id);
          nextUrl.searchParams.set("project_name", boundProject.name);
          window.history.replaceState({}, "", nextUrl.toString());
          try {
            const accessToken = await token();
            const sourceResponse = await fetch(`/api/workspaces/${encodeURIComponent(boundProject.id)}/source`, {
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store",
            });
            const sourceData = await sourceResponse.json().catch(() => ({}));
            if (sourceResponse.ok) setWorkManifest(sourceData.data || null);
          } catch { /* The project binding remains active; source context can be refreshed later. */ }
          const checklistItems = extractBramChecklist(String(d.reply || ""));
          if (checklistItems.length) {
            try {
              const accessToken = await token();
              const checklistResponse = await fetch("/api/bram/workspace", {
                method: "PUT",
                headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
                body: JSON.stringify({ project_id: boundProject.id, title: "Architecture checklist", items: checklistItems }),
              });
              if (checklistResponse.ok) {
                const savedChecklist = await checklistResponse.json();
                setProjectChecklist({ projectId: boundProject.id, checklist: { title: savedChecklist.checklist.title, items: savedChecklist.checklist.items } });
              }
            } catch { /* Checklist remains visible; the workspace panel reports storage errors on the next update. */ }
          }
        }
        if (previewElementForRequest && workProject) {
          try {
            const sourceResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { cache: "no-store" });
            const sourceData = await sourceResponse.json();
            if (sourceResponse.ok && Number(sourceData.data?.revision) > Number(workManifest?.revision || 0)) {
              setWorkManifest(sourceData.data);
              window.dispatchEvent(new CustomEvent("bram:workspace-saved", { detail: { projectId: workProject.id, savedAt: new Date().toISOString() } }));
            }
          } catch { /* The saved source remains available; preview can be refreshed manually. */ }
          setSelectedPreviewElement(null);
        }
        if (Number.isSafeInteger(d.platformCreditsRemaining)) setPlatformCredits(d.platformCreditsRemaining);
      }
      if (attachedDocuments.length) {
        const sentIds = new Set(attachedDocuments.map(document => document.assetId));
        setPendingDocuments(current => current.filter(document => !sentIds.has(document.assetId)));
      }
      if (attachedImages.length) {
        const sentImageIds = new Set(attachedImages.map(image => image.assetId));
        setPendingImages(current => current.filter(image => !sentImageIds.has(image.assetId)));
      }
      if (offlineDraft?.text === next && offlineDraft.mode === effectiveMode) {
        setOfflineDraft(null);
        window.localStorage.removeItem(OFFLINE_DRAFT_KEY);
      }
    } catch (e) {
      const hasUsefulPartial = Boolean(partialResponseRef.current.trim());
      setMessages((current) => current.filter((item, index) =>
        !(index === current.length - 1 && item.role === "assistant" && !item.content.trim())
      ));
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setFailedChatPrompt(next);
        if (hasUsefulPartial) setError("The stream stopped before completion. The partial response is preserved; retry to continue.");
        else {
          // Preserve the server's actionable error. A generic "too much detail"
          // message incorrectly blamed short prompts for provider, network,
          // authentication, rate-limit, and tool-execution failures.
          const failureMessage = e instanceof Error ? e.message.trim() : "";
          const isGenericNetworkFailure = /^(?:failed to fetch|load failed|network request failed)$/i.test(failureMessage);
          setError(
            failureMessage && !isGenericNetworkFailure
              ? failureMessage
              : "Bram couldn't reach the service to complete this request. Your prompt is still in the conversation; check your connection and try again."
          );
        }
      }
    } finally {
      chatAbortController.current = null;
      setLoading(false);
      if (!isGuest) void refreshPlanQuota();
    }
  }
  function stopGeneration() {
    chatAbortController.current?.abort();
    chatAbortController.current = null;
    setLoading(false);
  }
  async function loadToolOptions() {
    setLoadingToolOptions(true);
    setToolOptionsError("");
    try {
      const t = await token();
      const response = await fetch("/api/chat/tools", {
        headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Your tools could not be loaded.");
      setToolOptions(Array.isArray(data.tools) ? data.tools : []);
      setCustomAgentOptions(Array.isArray(data.agents) ? data.agents : []);
    } catch (cause) {
      setToolOptionsError(cause instanceof Error ? cause.message : "Your tools could not be loaded.");
    } finally {
      setLoadingToolOptions(false);
    }
  }
  async function generateImage() {
    setMenu(false);
    setLoading(true);
    setError("");
    try {
      const t = await token();
      const requestId = crypto.randomUUID();
      const prompt = input.trim() || "A modern business website hero image";
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestId, Authorization: `Bearer ${t}` },
        body: JSON.stringify({ session_id: sidRef.current, message: `Generate an image: ${prompt}`, request_id: requestId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Image generation failed");
      if (Number.isSafeInteger(d.platformCreditsRemaining)) setPlatformCredits(d.platformCreditsRemaining);
      setMessages((m) => [
        ...m,
        { role: "user", content: `Generate an image: ${prompt}` },
        { role: "assistant", content: d.reply, image: d.image, assetId: d.assetId },
      ]);
      setInput("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Image generation failed");
    } finally {
      setLoading(false);
    }
  }
  async function generateVisual(mode: "3d" | "diagram") {
    setMenu(false);
    setLoading(true);
    setError("");
    try {
      const t = await token();
      const requestId = crypto.randomUUID();
      const prompt = input.trim() || "A premium futuristic visual concept";
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestId, Authorization: `Bearer ${t}` },
        body: JSON.stringify({ session_id: sidRef.current, message: `Generate an image: ${prompt}`, image_mode: mode, request_id: requestId }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Visual generation failed");
      if (typeof d.image !== "string") throw new Error("No visual was returned.");
      if (Number.isSafeInteger(d.platformCreditsRemaining)) setPlatformCredits(d.platformCreditsRemaining);
      setMessages((m) => [
        ...m,
        { role: "user", content: `Generate an image: ${prompt}` },
        { role: "assistant", content: d.reply, image: d.image, assetId: d.assetId },
      ]);
      setInput("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Visual generation failed");
    } finally {
      setLoading(false);
    }
  }
  async function deleteChatImageAsset(assetId: string) {
    const t = await token();
    const response = await fetch(`/api/media/${encodeURIComponent(assetId)}`, {
      method: 'DELETE',
      headers: t ? { Authorization: `Bearer ${t}` } : {},
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The uploaded image could not be removed.');
  }
  async function removePendingChatImage(assetId: string) {
    setError('');
    try {
      await deleteChatImageAsset(assetId);
      setPendingImages(current => current.filter(item => item.assetId !== assetId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The uploaded image could not be removed.');
    }
  }
  async function uploadChatImages(files: File[]) {
    const availableSlots = Math.max(0, 7 - pendingImages.length);
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    if (imageFiles.length > availableSlots) setError('A Bram message can include up to seven images. Extra images were not added.');
    for (const file of imageFiles.slice(0, availableSlots)) {
      await uploadChatImage(file);
    }
  }
  async function uploadChatImage(file: File, replaceAssetId?: string) {
    if (!replaceAssetId && pendingImages.length >= 7) { setError('Attach up to seven images to one message.'); return; }
    if (file.size < 1 || file.size > 4 * 1024 * 1024) { setReplacingImageId(null); setError('Choose an image no larger than 4 MB.'); return; }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setReplacingImageId(null); setError('Use a PNG, JPEG, or WebP image.'); return; }
    setUploadingDocument(true);
    setError('');
    try {
      const t = await token();
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/chat/images', { method: 'POST', headers: t ? { Authorization: `Bearer ${t}` } : {}, body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Image upload failed.');
      const image = data.image as ChatImage;
      setPendingImages(current => replaceAssetId
        ? current.map(item => item.assetId === replaceAssetId ? image : item)
        : current.length < 7 ? [...current, image] : current);
      setReplacingImageId(null);
      setMenu(false);
      if (replaceAssetId) {
        try { await deleteChatImageAsset(replaceAssetId); }
        catch { setError('The replacement image is attached, but the previous private upload could not be cleaned up.'); }
      }
    } catch (cause) {
      setReplacingImageId(null);
      setError(cause instanceof Error ? cause.message : 'The image could not be uploaded.');
    } finally { setUploadingDocument(false); }
  }
  async function uploadChatDocument(file: File) {
    if (pendingDocuments.length >= 3) {
      setError("Attach up to three documents to one message.");
      return;
    }
    setUploadingDocument(true);
    setError("");
    try {
      const t = await token();
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/chat/documents", {
        method: "POST",
        headers: t ? { Authorization: `Bearer ${t}` } : {},
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Document upload failed.");
      const document = data.document as ChatDocument;
      setPendingDocuments(current => current.length < 3 ? [...current, document] : current);
      setMenu(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The document could not be uploaded.");
    } finally {
      setUploadingDocument(false);
    }
  }
  async function openWorkspaceFile(path: string) {
    if (!workProject) return;
    setWorkspaceFileBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source?path=${encodeURIComponent(path)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "This file could not be opened.");
      setEditingWorkspaceFile(path);
      setWorkspaceFileContent(result.data.content || "");
      setWorkspaceFileDirty(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "File could not be opened."); }
    finally { setWorkspaceFileBusy(false); }
  }
  async function saveAssistantCode(code: string) {
    if (!workProject || !workManifest || !code.trim() || workspaceFileBusy) return;
    setWorkspaceFileBusy(true);
    setError("");
    try {
      const source = code.trim();
      const isCompleteHtmlDocument = /^(?:<!doctype\s+html\b|<html\b)/i.test(source)
        || (/<html\b/i.test(source) && /<body\b/i.test(source));
      const path = isCompleteHtmlDocument
        ? "index.html"
        : "src/generated/bram-response-" + (workManifest.revision + 1) + ".tsx";
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, content: code, revision: workManifest.revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The assistant code could not be saved.");
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { cache: "no-store" });
      const manifestData = await manifestResponse.json();
      if (!manifestResponse.ok) throw new Error(manifestData.error || "Code was saved, but project read-back failed.");
      if (!manifestData.data?.files?.some((file: { path: string }) => file.path === path)) {
        throw new Error("The save endpoint did not confirm the new file during read-back.");
      }
      const fileReadback = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source?path=${encodeURIComponent(path)}`, { cache: "no-store" });
      const fileReadbackData = await fileReadback.json().catch(() => ({}));
      if (!fileReadback.ok || fileReadbackData.data?.content !== code) {
        throw new Error("The generated file was not confirmed by an exact source read-back.");
      }
      setWorkManifest(manifestData.data);
      setWorkspaceMode("work");
      setEditingWorkspaceFile(path);
      setWorkspaceFileContent(code);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The assistant code could not be saved.");
    } finally {
      setWorkspaceFileBusy(false);
    }
  }

  async function saveWorkspaceFile() {
    if (isGuest) { setSignInPromptOpen(true); return; }
    if (!workProject || !workManifest || !editingWorkspaceFile) return;
    setWorkspaceFileBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: editingWorkspaceFile, content: workspaceFileContent, revision: workManifest.revision }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "File could not be saved.");
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { cache: "no-store" });
      const manifestData = await manifestResponse.json();
      if (!manifestResponse.ok) throw new Error(manifestData.error || "File saved, but workspace metadata could not refresh.");
      const fileReadback = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source?path=${encodeURIComponent(editingWorkspaceFile)}`, { cache: "no-store" });
      const fileReadbackData = await fileReadback.json().catch(() => ({}));
      if (!fileReadback.ok || fileReadbackData.data?.content !== workspaceFileContent) {
        throw new Error("The saved file could not be confirmed by an exact source read-back.");
      }
      setWorkManifest(manifestData.data);
      setWorkspaceFileDirty(false);
      // Keep the active file open after saving so the user can continue inspecting it.
    } catch (cause) { setError(cause instanceof Error ? cause.message : "File could not be saved."); }
    finally { setWorkspaceFileBusy(false); }
  }

  async function loadWorkspaceHistory() {
    if (!workProject) return;
    setWorkspaceHistoryBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/history`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Version history could not be loaded.");
      setWorkspaceRevisions(Array.isArray(result.revisions) ? result.revisions : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Version history could not be loaded."); }
    finally { setWorkspaceHistoryBusy(false); }
  }
  async function restoreWorkspaceVersion(revision: number) {
    if (!workProject || !workManifest || workspaceFileBusy) return;
    if (!window.confirm(`Restore workspace revision ${revision}? Your current files will be preserved as a new revision.`)) return;
    setWorkspaceFileBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/history`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, expected_revision: workManifest.revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Workspace revision could not be restored.");
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { cache: "no-store" });
      const manifestData = await manifestResponse.json();
      if (!manifestResponse.ok) throw new Error(manifestData.error || "Revision restored, but the file list could not refresh.");
      setWorkManifest(manifestData.data);
      setEditingWorkspaceFile("");
      await loadWorkspaceHistory();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Workspace revision could not be restored."); }
    finally { setWorkspaceFileBusy(false); }
  }

  async function syncWorkspaceToGithub() {
    if (!workProject || githubSyncBusy) return;
    const target = githubRepository.trim();
    if (!window.confirm(target ? `Sync this project to ${target} on a new feature branch? No default branch will be overwritten.` : "Create a private GitHub repository and sync this project to a new feature branch?")) return;
    setGithubSyncBusy(true); setGithubSyncResult(null); setError("");
    try {
      const syncUrl = `/api/workspaces/${encodeURIComponent(workProject.id)}/github-sync`;
      const connectionResponse = await fetch(syncUrl, { cache: "no-store" });
      const connectionData = await connectionResponse.json().catch(() => ({}));
      let result: any;
      if (connectionResponse.ok && connectionData.connection &&
          (!target || target.toLowerCase() === String(connectionData.connection.repository_full_name || "").toLowerCase())) {
        const response = await fetch(syncUrl, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "push", confirm: true }),
        });
        result = await response.json();
        if (!response.ok) throw new Error(result.error || "GitHub push failed.");
        setGithubSyncResult({ repository: connectionData.connection.repository_full_name, branch: result.branch, url: result.commit_url || connectionData.connection.repository_url, commit: result.commit_sha, changedFiles: Array.isArray(result.changed_files) ? result.changed_files.length : 0, verified: result.verified === true });
      } else {
        const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/github`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ repository_full_name: target, confirm: true }),
        });
        result = await response.json();
        if (!response.ok) throw new Error(result.error || "GitHub sync failed.");
        setGithubSyncResult({ repository: result.repository, branch: result.branch, url: result.url, commit: result.commit, changedFiles: workManifest?.files.length ?? 0, verified: result.verified === true });
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "GitHub sync failed."); }
    finally { setGithubSyncBusy(false); }
  }

  async function pullWorkspaceFromGithub() {
    if (!workProject || githubSyncBusy) return;
    if (!window.confirm("Pull the linked GitHub feature branch into this workspace? Your current source will be saved as a restorable revision first.")) return;
    setGithubSyncBusy(true); setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/github-sync`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pull", confirm: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "GitHub pull failed.");
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/source`, { cache: "no-store" });
      const manifestData = await manifestResponse.json();
      if (!manifestResponse.ok) throw new Error(manifestData.error || "GitHub files were imported, but the workspace manifest could not refresh.");
      setWorkManifest(manifestData.data);
      setGithubRepository(result.repository || githubRepository);
      setGithubSyncResult({ repository: result.repository, branch: result.branch, url: `https://github.com/${result.repository}`, commit: result.commit_sha || "", changedFiles: result.imported?.fileCount ?? 0, verified: true });
      await loadWorkspaceHistory();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "GitHub pull failed."); }
    finally { setGithubSyncBusy(false); }
  }

  async function runWorkspaceOperation(operation: "inspect" | "install" | "test" | "typecheck" | "lint" | "build" | "framework_build" | "framework_test" | "framework_check" | "git_status" | "git_diff") {
    if (!workProject || workspaceRuntimeBusy) return;
    setWorkspaceRuntimeBusy(operation);
    setWorkspaceRuntimeResult(null);
    setError("");
    try {
      const response = await fetch(`/api/workspaces/${encodeURIComponent(workProject.id)}/runtime`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The GitHub-hosted workspace job could not be queued.");
      const queued = result;
      setWorkspaceRuntimeResult({ operation, status: queued.status || "queued", provider: queued.provider, job_id: queued.job_id, message: "Queued on a fresh GitHub-hosted runner. Waiting for execution results…" });
      if (queued.job_id) {
        for (let attempt = 0; attempt < 45; attempt += 1) {
          await new Promise(resolve => setTimeout(resolve, 2000));
          const statusResponse = await fetch(`/api/runtime/jobs/${encodeURIComponent(queued.job_id)}`, { cache: "no-store" });
          const statusData = await statusResponse.json();
          if (!statusResponse.ok) throw new Error(statusData.error || "Runtime job status could not be retrieved.");
          const job = statusData.job;
          if (job.status === "completed" || job.status === "failed") {
            setWorkspaceRuntimeResult({ operation, status: job.status, ok: job.status === "completed" && job.result?.exit_code === 0, exit_code: job.result?.exit_code ?? null, stdout: job.result?.stdout || "", stderr: job.result?.stderr || job.error || "", provider: "github_actions", job_id: queued.job_id, message: job.status === "completed" ? "Execution finished." : (job.error || "Execution failed.") });
            return;
          }
          setWorkspaceRuntimeResult({ operation, status: job.status, provider: "github_actions", job_id: queued.job_id, message: "Runner is processing the job…" });
        }
        setWorkspaceRuntimeResult({ operation, status: "running", provider: "github_actions", job_id: queued.job_id, message: "The job is still running. You can check its status again using the job ID." });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Workspace runtime operation failed.");
    } finally { setWorkspaceRuntimeBusy(""); }
  }

  async function uploadWorkFiles(files: File[]) {
    if (!files.length) return;
    setWorkUploading(true);
    setError("");
    try {
      let project = workProject;
      if (!project) {
        const first = files[0].name.replace(/\.(zip)$/i, "").replace(/[-_]+/g, " ").slice(0, 100) || "My project workspace";
        const created = await fetch("/api/workspaces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: first }) });
        const createdData = await created.json();
        if (!created.ok || !createdData.data?.id) throw new Error(createdData.error || "A project workspace could not be created.");
        project = { id: createdData.data.id, name: createdData.data.project_name || first };
        setWorkProject(project);
      }
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch(`/api/workspaces/${encodeURIComponent(project.id)}/source`, { method: "POST", body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Could not add ${file.name} to the workspace.`);
      }
      const manifestResponse = await fetch(`/api/workspaces/${encodeURIComponent(project.id)}/source`, { cache: "no-store" });
      const manifestData = await manifestResponse.json();
      if (!manifestResponse.ok) throw new Error(manifestData.error || "Workspace files were saved but could not be listed.");
      setWorkManifest(manifestData.data);
      setInput(current => current || "Inspect this project workspace. Map its architecture, identify the important files, and tell me what you recommend we work on first.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project files could not be saved.");
    } finally {
      setWorkUploading(false);
    }
  }

  async function reviewFile(file: File) {
    if (file.type.startsWith('image/')) { await uploadChatImage(file); return; }
    if (CHAT_DOCUMENT_EXTENSIONS.test(file.name)) {
      await uploadChatDocument(file);
      return;
    }
    setMenu(false);
    setLoading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/file-review", { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "File review failed");
      setMessages((m) => [
        ...m,
        { role: "user", content: `Uploaded ${file.name}` },
        { role: "assistant", content: d.reply || "File received." },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "File upload failed");
    } finally {
      setLoading(false);
    }
  }
  function stopRecording() {
    if (media.current && media.current.state !== "inactive")
      media.current.stop();
    setRecording(false);
  }
  function cancelDictation() {
    dictationCancelled.current = true;
    chunks.current = [];
    if (media.current && media.current.state !== "inactive") media.current.stop();
    else setDictationActive(false);
    setRecording(false);
    setDictationActive(false);
  }
  async function startVoiceInput() {
    if (recording) {
      stopRecording();
      return;
    }
    try {
      dictationCancelled.current = false;
      setDictationElapsed(0);
      // Unlock the output context synchronously from the microphone button gesture.
      // Mobile browsers may reject HTMLMediaElement.play() after the async upload completes.
      const outputContext = voiceLoopAudioContext.current || new AudioContext();
      voiceLoopAudioContext.current = outputContext;
      const outputReady = outputContext.resume();
      const s = await navigator.mediaDevices.getUserMedia({ audio: selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : true });
      await outputReady;
      const rec = new MediaRecorder(s);
      chunks.current = [];
      rec.ondataavailable = (e) => chunks.current.push(e.data);
      rec.onstop = async () => {
        s.getTracks().forEach((t) => t.stop());
        if (dictationCancelled.current) {
          chunks.current = [];
          setDictationActive(false);
          setRecording(false);
          return;
        }
        setLoading(true);
        setError("");
        try {
          const fd = new FormData();
          fd.append(
            "audio",
            new Blob(chunks.current, { type: "audio/webm" }),
            "voice.webm",
          );
          fd.append("mode", voiceFallbackMode ? "chat" : "transcribe");
          fd.append("session_id", sidRef.current);
          const r = await fetch("/api/voice", { method: "POST", body: fd });
          if (!r.ok) {
            const d = await r.json().catch(() => ({}));
            throw new Error(d.error || "Voice processing failed");
          }
          const voiceResult = await r.json() as { transcript?: string; assistantReply?: string; audio?: { data?: string; contentType?: string } };
          const text = typeof voiceResult.transcript === "string" ? voiceResult.transcript : "";
          const assistantReply = typeof voiceResult.assistantReply === "string" ? voiceResult.assistantReply : "";
          if (!text.trim()) throw new Error("No speech was detected.");
          if (voiceFallbackMode) {
            setMessages((current) => [...current, { role: "user", content: text }, { role: "assistant", content: assistantReply || "I could not form a response to that." }]);
            setVoiceStatus("Speaking");
          } else {
            setInput(text);
          }
          const audioData = typeof voiceResult.audio?.data === "string" ? atob(voiceResult.audio.data) : "";
          const audioBytes = new Uint8Array(audioData.length);
          for (let index = 0; index < audioData.length; index += 1) audioBytes[index] = audioData.charCodeAt(index);
          if (audioBytes.byteLength) {
            const context = voiceLoopAudioContext.current;
            if (!context) throw new Error("Voice audio output is not ready. Tap the microphone and try again.");
            if (context.state !== "running") await context.resume();
            const audioBufferCopy = new ArrayBuffer(audioBytes.byteLength);
            new Uint8Array(audioBufferCopy).set(audioBytes);
            const decoded = await context.decodeAudioData(audioBufferCopy);
            voiceLoopPlaybackSource.current?.stop();
            const playback = context.createBufferSource();
            playback.buffer = decoded;
            playback.connect(context.destination);
            playback.onended = () => {
              if (voiceLoopPlaybackSource.current === playback) voiceLoopPlaybackSource.current = null;
              if (voiceFallbackMode) setVoiceStatus("Listening");
            };
            voiceLoopPlaybackSource.current = playback;
            playback.start();
          } else if (voiceFallbackMode) {
            setVoiceStatus("Listening");
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : "Transcription failed");
        } finally {
          setLoading(false);
          setDictationActive(false);
        }
      };
      media.current = rec;
      rec.start();
      setRecording(true);
      setDictationActive(true);
    } catch {
      setDictationActive(false);
      setError("Microphone permission was denied or unavailable.");
    }
  }
  function stopHandsFreeVoiceLoop() {
    voiceLoopActive.current = false;
    if (voiceMonitorTimer.current !== null) window.clearInterval(voiceMonitorTimer.current);
    voiceMonitorTimer.current = null;
    voiceTurnAbort.current?.abort();
    voiceTurnAbort.current = null;
    if (voicePlayback.current) {
      voicePlayback.current.pause();
      voicePlayback.current.src = "";
      voicePlayback.current = null;
    }
    if (voiceLoopPlaybackSource.current) {
      try { voiceLoopPlaybackSource.current.stop(); } catch {}
      voiceLoopPlaybackSource.current.disconnect();
      voiceLoopPlaybackSource.current = null;
    }
    voiceLoopAnalyser.current = null;
    void voiceLoopAudioContext.current?.close().catch(() => {});
    voiceLoopAudioContext.current = null;
  }

  async function captureHandsFreeVoiceTurn() {
    if (!voiceLoopActive.current) return;
    try {
      let local = stream.current;
      if (!local || local.getAudioTracks().every(track => track.readyState !== "live")) {
        local = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        stream.current = local;
      }
      if (!voiceLoopActive.current) return;
      if (!voiceLoopAudioContext.current) voiceLoopAudioContext.current = new AudioContext();
      const context = voiceLoopAudioContext.current;
      if (context.state !== "running") await context.resume();
      if (!voiceLoopAnalyser.current) {
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(local).connect(analyser);
        voiceLoopAnalyser.current = analyser;
      }
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "";
      const recorder = new MediaRecorder(local, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      let speechStartedAt = 0;
      let silenceStartedAt = 0;
      let consecutiveSpeechFrames = 0;
      let speechEnergyMs = 0;
      let finished = false;
      const samples = new Uint8Array(voiceLoopAnalyser.current?.fftSize || 1024);
      const stopMonitor = () => {
        if (voiceMonitorTimer.current !== null) window.clearInterval(voiceMonitorTimer.current);
        voiceMonitorTimer.current = null;
      };
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        setRecording(false);
        stopMonitor();
        if (!voiceLoopActive.current || finished) return;
        finished = true;
        const audioBlob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        if (!speechStartedAt || audioBlob.size < 2048 || speechEnergyMs < 300) {
          setVoiceStatus("Listening");
          setVoiceCaption("Tap mic to speak");
          setVoiceAwaitingTap(true);
          return;
        }
        setVoiceAwaitingTap(false);
        setVoiceStatus("Thinking");
        setVoiceCaption("Processing your voice message…");
        let voiceTurnId: string | null = null;
        try {
          const form = new FormData();
          form.append("audio", audioBlob, "bram-voice.webm");
          form.append("mode", "chat");
          form.append("session_id", sidRef.current);
          const accessToken = await token();
          const controller = new AbortController();
          voiceTurnAbort.current = controller;
          const response = await fetch("/api/voice", {
            method: "POST",
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
            body: form,
            signal: controller.signal,
            cache: "no-store",
          });
          const result = await response.json().catch(() => ({})) as {
            error?: string; transcript?: string; assistantReply?: string;
            audio?: { data?: string; contentType?: string };
          };
          if (!response.ok) throw new Error(result.error || "Bram could not process that voice turn.");
          if (!result.transcript?.trim()) throw new Error("No speech was detected. Please try again.");
          if (!result.assistantReply?.trim()) throw new Error("Bram received your transcript but did not return an answer.");
          voiceTurnId = crypto.randomUUID();
          setMessages(current => [...current,
            { role: "user", content: result.transcript!, voiceTurnId: voiceTurnId! },
            { role: "assistant", content: result.assistantReply!, voiceTurnId: voiceTurnId!, voicePlaybackState: result.audio?.data ? "preparing" : "ended" },
          ]);
          setVoiceCaption(result.assistantReply);
          if (result.audio?.data) {
            const binary = atob(result.audio.data);
            const bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
            const context = voiceLoopAudioContext.current;
            if (!context) throw new Error("Voice audio output is not ready. End the call and reconnect.");
            if (context.state !== "running") await context.resume();
            const audioBufferCopy = new ArrayBuffer(bytes.byteLength);
            new Uint8Array(audioBufferCopy).set(bytes);
            const decoded = await context.decodeAudioData(audioBufferCopy);
            const playback = context.createBufferSource();
            playback.buffer = decoded;
            playback.connect(context.destination);
            voiceLoopPlaybackSource.current = playback;
            const updateVoiceMessage = (patch: Partial<Msg>) => setMessages(current => current.map(item => item.voiceTurnId !== voiceTurnId || item.role !== "assistant" ? item : { ...item, ...patch }));
            updateVoiceMessage({ voiceDuration: decoded.duration });
            playback.onended = () => {
              if (voicePlaybackTimer.current !== null) window.clearInterval(voicePlaybackTimer.current);
              voicePlaybackTimer.current = null;
              updateVoiceMessage({ voicePlaybackState: "ended", voiceCurrentTime: decoded.duration });
              playback.disconnect();
              if (voiceLoopPlaybackSource.current === playback) voiceLoopPlaybackSource.current = null;
              if (voiceLoopActive.current) {
                setVoiceStatus("Listening");
                setVoiceAwaitingTap(false);
                window.setTimeout(() => { void captureHandsFreeVoiceTurn(); }, 250);
              }
            };
            setVoiceStatus("Speaking");
            updateVoiceMessage({ voicePlaybackState: "playing" });
            voicePlaybackStartedAt.current = context.currentTime;
            if (voicePlaybackTimer.current !== null) window.clearInterval(voicePlaybackTimer.current);
            voicePlaybackTimer.current = window.setInterval(() => {
              const elapsed = Math.min(decoded.duration, Math.max(0, context.currentTime - voicePlaybackStartedAt.current));
              updateVoiceMessage({ voiceCurrentTime: elapsed, voiceDuration: decoded.duration });
            }, 200);
            playback.start();
          } else if ("speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined") {
            const utterance = new SpeechSynthesisUtterance(result.assistantReply);
            utterance.lang = "en-NG";
            utterance.rate = 0.98;
            utterance.onend = () => {
              if (!voiceLoopActive.current) return;
              setVoiceStatus("Listening");
              setVoiceAwaitingTap(false);
              window.setTimeout(() => { void captureHandsFreeVoiceTurn(); }, 250);
            };
            utterance.onerror = () => {
              if (!voiceLoopActive.current) return;
              setVoiceStatus("Listening");
              setVoiceAwaitingTap(false);
              window.setTimeout(() => { void captureHandsFreeVoiceTurn(); }, 500);
            };
            window.speechSynthesis.cancel();
            setVoiceStatus("Speaking");
            window.speechSynthesis.speak(utterance);
          } else {
            setVoiceStatus("Listening");
            setVoiceAwaitingTap(false);
            window.setTimeout(() => { void captureHandsFreeVoiceTurn(); }, 250);
          }
        } catch (error) {
          if (voiceTurnId) {
            setMessages(current => current.map(item => item.voiceTurnId === voiceTurnId && item.role === "assistant"
              ? { ...item, content: "Bram could not complete this voice response.", voicePlaybackState: "failed" as const }
              : item));
          }
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            setError(error instanceof Error ? error.message : "Voice chat failed.");
            setVoiceStatus("Listening");
            setVoiceCaption("Tap mic to speak");
            setVoiceAwaitingTap(true);
          }
        } finally {
          voiceTurnAbort.current = null;
        }
      };
      recorder.onerror = () => {
        stopMonitor();
        if (voiceLoopActive.current) window.setTimeout(() => { void captureHandsFreeVoiceTurn(); }, 500);
      };
      recorder.start(200);
      media.current = recorder;
      setRecording(true);
      setVoiceStatus("Listening");
      voiceMonitorTimer.current = window.setInterval(() => {
        if (!voiceLoopActive.current || recorder.state !== "recording") {
          stopMonitor();
          return;
        }
        const analyser = voiceLoopAnalyser.current;
        if (!analyser) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const normalized = (samples[index] - 128) / 128;
          sum += normalized * normalized;
        }
        const rms = Math.sqrt(sum / samples.length);
        const now = Date.now();
        if (rms > 0.025) {
          consecutiveSpeechFrames += 1;
          if (consecutiveSpeechFrames >= 3) {
            if (!speechStartedAt) speechStartedAt = now - 200;
            speechEnergyMs += 100;
          }
          silenceStartedAt = 0;
        } else {
          consecutiveSpeechFrames = 0;
          if (speechStartedAt && !silenceStartedAt) silenceStartedAt = now;
        }
        if ((speechStartedAt && silenceStartedAt && now - silenceStartedAt >= 1500) ||
            (!speechStartedAt && now - (recorder as MediaRecorder & { startedAt?: number }).startedAt! >= 12000) ||
            (speechStartedAt && now - speechStartedAt >= 25000)) {
          stopMonitor();
          if (recorder.state === "recording") recorder.stop();
        }
      }, 100);
      (recorder as MediaRecorder & { startedAt?: number }).startedAt = Date.now();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Microphone permission was denied or unavailable.");
      setVoiceStatus("Error");
      endVoiceChat();
    }
  }

  async function startHandsFreeVoiceLoop() {
    voiceLoopActive.current = true;
    setVoiceAwaitingTap(false);
    setVoiceStatus("Listening");
    await captureHandsFreeVoiceTurn();
  }

  async function connectGeminiLive(session: { token: string; model: string; voice?: string }) {
    const existing = stream.current;
    const local = existing && existing.getAudioTracks().some(track => track.readyState === "live")
      ? existing
      : await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : {}),
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
    stream.current = local;
    const context = voiceLoopAudioContext.current || new AudioContext();
    liveAudioContext.current = context;
    if (context.state !== "running") await context.resume();
    const ai = new GoogleGenAI({ apiKey: session.token, httpOptions: { apiVersion: "v1alpha" } });
    const liveConfig = {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: session.voice || "Kore" } } },
      systemInstruction: LIVE_VOICE_SYSTEM_INSTRUCTION,
    };
    liveSessionActive.current = true;
    const connected = await ai.live.connect({
      model: session.model,
      config: liveConfig,
      callbacks: {
        onopen: () => setVoiceStatus("Listening"),
        onmessage: (message) => {
          const content = message.serverContent;
          const transcriptionContent = content as unknown as {
            inputTranscription?: { text?: string };
            outputTranscription?: { text?: string };
          } | undefined;
          const userPhrase = transcriptionContent?.inputTranscription?.text?.trim();
          const bramPhrase = transcriptionContent?.outputTranscription?.text?.trim();
          if (userPhrase) { setVoiceCaption(userPhrase); setVoiceStatus("Thinking"); }
          if (bramPhrase) { setVoiceCaption(bramPhrase); setVoiceStatus("Speaking"); }
          if (content?.interrupted) {
            livePlaybackSources.current.forEach((source) => { try { source.stop(); } catch {} });
            livePlaybackSources.current.clear();
            livePlaybackAt.current = 0;
          }
          for (const part of content?.modelTurn?.parts || []) {
            const blob = part.inlineData;
            if (!blob?.data || !blob.mimeType?.startsWith("audio/pcm")) continue;
            const outputContext = liveAudioContext.current;
            if (!outputContext) continue;
            const samples = decodePcm16(blob.data);
            if (!samples.length) continue;
            const sampleRate = Number(blob.mimeType.match(/rate=(\d+)/)?.[1]) || 24000;
            const buffer = outputContext.createBuffer(1, samples.length, sampleRate);
            buffer.copyToChannel(samples, 0);
            const source = outputContext.createBufferSource();
            source.buffer = buffer;
            source.connect(outputContext.destination);
            livePlaybackSources.current.add(source);
            source.onended = () => {
              livePlaybackSources.current.delete(source);
              if (liveSessionActive.current && livePlaybackSources.current.size === 0) setVoiceStatus("Listening");
            };
            const startAt = Math.max(outputContext.currentTime + 0.02, livePlaybackAt.current);
            source.start(startAt);
            livePlaybackAt.current = startAt + buffer.duration;
            setVoiceLocked(true);
            setVoiceStatus("Speaking");
          }
          if ((content?.turnComplete || content?.waitingForInput) &&
              livePlaybackSources.current.size === 0 &&
              livePlaybackAt.current <= (liveAudioContext.current?.currentTime || 0) + 0.05) {
            setVoiceStatus("Listening");
          }
        },
        onerror: () => {
          setError("The live voice connection encountered an error. End the call and try again.");
          endVoiceChat();
          setVoiceStatus("Error");
        },
        onclose: () => {
          if (!liveSessionActive.current) return;
          setError("The live voice connection closed. Start a new call to continue.");
          endVoiceChat();
        },
      },
    });
    geminiLiveSession.current = connected;

    const source = context.createMediaStreamSource(local);
    const processor = context.createScriptProcessor(2048, 1, 1);
    const silentGain = context.createGain();
    silentGain.gain.value = 0;
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(context.destination);
    processor.onaudioprocess = (event) => {
      if (!liveSessionActive.current || local.getAudioTracks().every((track) => !track.enabled)) return;
      const samples = resampleTo16k(event.inputBuffer.getChannelData(0), context.sampleRate);
      if (!samples.length) return;
      try {
        connected.sendRealtimeInput({ audio: { data: encodePcm16(samples), mimeType: "audio/pcm;rate=16000" } });
      } catch {
        setVoiceStatus("Error");
      }
    };
    liveMicSource.current = source;
    liveMicProcessor.current = processor;
    liveSilentGain.current = silentGain;
    setVoiceLocked(true);
    setVoiceStatus("Listening");
    liveSessionTimer.current = window.setTimeout(() => {
      setError("This live voice session reached its five-minute limit. Start a new call to continue.");
      endVoiceChat();
    }, 5 * 60 * 1000);
  }
  async function startVoiceChat() {
    if (voiceOpen) {
      endVoiceChat();
      return;
    }
    setVoiceOpen(true);
    setVoiceLocked(false);
    setVoiceCaption("");
    setVoiceStatus("Connecting");
    setError("");
    try {
      // Request microphone access and resume audio output directly from the tap.
      // Mobile Safari/Chrome may reject these APIs when first invoked after a network await.
      const context = new AudioContext();
      voiceLoopAudioContext.current = context;
      const audioReady = context.resume();
      const microphoneReady = navigator.mediaDevices.getUserMedia({
        audio: {
          ...(selectedAudioDevice ? { deviceId: { exact: selectedAudioDevice } } : {}),
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const [, local] = await Promise.all([audioReady, microphoneReady]);
      stream.current = local;
      setVoiceStatus("Listening");
      setVoiceCaption("Microphone ready. Connecting to Bram…");
      const t = await token();
      const r = await fetch("/api/realtime/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(t ? { Authorization: `Bearer ${t}` } : {}),
        },
        body: JSON.stringify({ voice }),
      });
      const session = await r.json();
      if (!r.ok) throw new Error(session.error || "Unable to start voice chat");
      if (session.mode === "gemini_live" && typeof session.token === "string" && typeof session.model === "string") {
        setVoiceFallbackMode(false);
        await connectGeminiLive(session);
        return;
      }
      if (session.mode === "gemini_turn_based") {
        setVoiceFallbackMode(true);
        await startHandsFreeVoiceLoop();
        return;
      }
      throw new Error("Braverton voice received an unsupported session mode. Restart the voice session and try again.");

    } catch (e) {
      setVoiceStatus("Error");
      const voiceErrorName = e && typeof e === 'object' && 'name' in e ? String((e as { name?: unknown }).name || '') : '';
      const voiceErrorMessage = voiceErrorName === 'NotAllowedError' || voiceErrorName === 'PermissionDeniedError'
        ? "Microphone permission is blocked. Allow microphone access for this site in Chrome's site settings, then start Bram Voice again."
        : voiceErrorName === 'NotFoundError'
          ? 'No microphone was found. Connect or enable a microphone, then try again.'
          : e instanceof Error ? e.message : "Voice chat could not connect";
      setError(voiceErrorMessage);
      setVoiceOpen(false);
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      void voiceLoopAudioContext.current?.close().catch(() => {});
      voiceLoopAudioContext.current = null;
      setVoiceCaption("");
    }
  }
  function endVoiceChat() {
    stopHandsFreeVoiceLoop();
    if (voicePlaybackTimer.current !== null) window.clearInterval(voicePlaybackTimer.current);
    voicePlaybackTimer.current = null;
    if (voiceLoopPlaybackSource.current) {
      try { voiceLoopPlaybackSource.current.stop(); } catch {}
      voiceLoopPlaybackSource.current.disconnect();
      voiceLoopPlaybackSource.current = null;
    }
    void voiceLoopAudioContext.current?.close().catch(() => {});
    voiceLoopAudioContext.current = null;
    if (recording) stopRecording();
    liveSessionActive.current = false;
    if (liveSessionTimer.current !== null) window.clearTimeout(liveSessionTimer.current);
    liveSessionTimer.current = null;
    if (liveMicProcessor.current) liveMicProcessor.current.onaudioprocess = null;
    try { liveMicProcessor.current?.disconnect(); } catch {}
    try { liveMicSource.current?.disconnect(); } catch {}
    try { liveSilentGain.current?.disconnect(); } catch {}
    liveMicProcessor.current = null;
    liveMicSource.current = null;
    liveSilentGain.current = null;
    try { geminiLiveSession.current?.close(); } catch {}
    geminiLiveSession.current = null;
    livePlaybackSources.current.forEach((source) => { try { source.stop(); } catch {} });
    livePlaybackSources.current.clear();
    livePlaybackAt.current = 0;
    void liveAudioContext.current?.close().catch(() => {});
    liveAudioContext.current = null;
    setVoiceFallbackMode(false);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    pc.current?.close();
    pc.current = null;
    setVoiceOpen(false);
    setMuted(false);
    setVoiceLocked(false);
    setVoiceStatus("Ended");
    setVoiceCaption("");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }
  function toggleMute() {
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
    setMuted((v) => !v);
    setVoiceStatus(!muted ? "Muted" : "Listening");
  }
  const activeProjectResources = projectResources && workProject && projectResources.projectId === workProject.id ? projectResources.items : [];
  const activeProjectChecklist = projectChecklist && workProject && projectChecklist.projectId === workProject.id ? projectChecklist.checklist : null;
  const inputs = (
    <>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) replacingImageId ? void uploadChatImage(files[0], replacingImageId) : void uploadChatImages(files);
          else setReplacingImageId(null);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) replacingImageId ? void uploadChatImage(f, replacingImageId) : void reviewFile(f);
          else setReplacingImageId(null);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.zip,.ts,.tsx,.js,.jsx,.mjs,.cjs,.css,.scss,.html,.htm,.py,.sql,.yml,.yaml,.toml,.xml,.sh"
        className="hidden"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) {
            if (replacingImageId && files[0]) void uploadChatImage(files[0], replacingImageId);
            else if (workspaceMode === "work") void uploadWorkFiles(files.slice(0, 20));
            else if (files.every(file => file.type.startsWith('image/'))) void uploadChatImages(files);
            else void (async () => { for (const file of files) await reviewFile(file); })();
          } else setReplacingImageId(null);
          e.currentTarget.value = "";
        }}
      />
    </>
  );
  const tools: Array<[LucideIcon, string, () => void]> = [
    [Camera, "Camera", () => cameraRef.current?.click()],
    [ImageIcon, "Photos", () => photoRef.current?.click()],
    [Paperclip, "Files", () => { if (isGuest) { setSignInPromptOpen(true); return; } fileRef.current?.click(); }],
    [
      Search,
      "Web research",
      () => {
        setMenu(false);
        if (input.trim()) research();
      },
    ],
    [Brain, "Think deeper", () => send(input, "deep")],
    [Wrench, "Choose an approved read-only tool", () => { void loadToolOptions(); }],
    [ImageIcon, "Generate image · 1 credit", generateImage],
    [Video, "Generate video", prepareVideo],
    [Sparkles, "Generate 3D visual", () => generateVisual("3d")],
    [Sparkles, "Generate diagram", () => generateVisual("diagram")],
    [
      Code2,
      "Write code",
      () => send("Help me write the code for this: " + input),
    ],
    [
      Globe2,
      "Create website",
      () => send("Help me create a website: " + input),
    ],
  ];
  const composer = (
    <div ref={menuRef} className="relative">
      {pendingImages.length > 0 && <div className="mb-2 flex flex-wrap gap-2" aria-label="Image attachments">
        {pendingImages.map(image => <div key={image.assetId} className="relative h-20 w-20 overflow-hidden rounded-xl border border-white/10 bg-black/30">
          <Image src={image.previewUrl} alt={image.fileName || 'Image attachment'} fill unoptimized className="object-cover" sizes="80px" />
          <div className="absolute inset-x-1 bottom-1 flex justify-center gap-1">
            <button type="button" onClick={() => { setReplacingImageId(image.assetId); photoRef.current?.click(); }} aria-label={`Replace ${image.fileName}`} className="rounded-md bg-black/85 px-1.5 py-1 text-[9px] font-semibold text-white">Replace</button>
            <button type="button" onClick={() => void removePendingChatImage(image.assetId)} aria-label={`Remove ${image.fileName}`} className="rounded-md bg-black/85 p-1 text-white"><X size={11}/></button>
          </div>
        </div>)}
      </div>}
      {pendingDocuments.length > 0 && <div className="mb-2 flex flex-wrap gap-2">
        {pendingDocuments.map(document => <div key={document.assetId} className="inline-flex max-w-full items-center gap-2 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2 text-xs text-zinc-300">
          <Paperclip size={13} className="shrink-0 text-[var(--gold)]"/>
          <span className="max-w-48 truncate">{document.fileName}</span>
          <button type="button" onClick={() => setPendingDocuments(current => current.filter(item => item.assetId !== document.assetId))} aria-label={`Remove ${document.fileName}`} className="text-zinc-500 hover:text-white"><X size={13}/></button>
        </div>)}
      </div>}
      {uploadingDocument && <p className="mb-2 text-xs text-zinc-500" role="status">Uploading attachment…</p>}
      {/\b(import|bring in|existing repo|existing project)\b/i.test(input) && !/\b(don't|do not|never)\s+(want to\s+)?import\b/i.test(input) && <ProjectImportCard onImported={(project) => {
        setWorkProject(project);
        setWorkspaceMode("work");
        setInput("");
        const nextUrl = new URL(window.location.pathname + window.location.search, window.location.origin);
        nextUrl.searchParams.set("project_id", project.id);
        nextUrl.searchParams.set("project_name", project.name);
        nextUrl.searchParams.delete("intent");
        window.history.replaceState({}, "", nextUrl.toString());
        void fetch(`/api/workspaces/${encodeURIComponent(project.id)}/source`, { cache: "no-store" }).then(async response => {
          const result = await response.json();
          if (response.ok) setWorkManifest(result.data);
        });
      }} />}

      <div className="flex flex-col gap-2 rounded-2xl border border-white/[.13] bg-[#151515] p-2 sm:p-3 shadow-[0_12px_35px_rgba(0,0,0,.22)]">
        {fastQuotaBannerVisible && <div className="flex items-start gap-3 rounded-xl border border-amber-300/20 bg-[#201b24]/90 px-3 py-2.5 shadow-sm backdrop-blur-xl">
          <div className="min-w-0 flex-1 text-[11px] leading-5 text-zinc-300">You&apos;ve used your 10 free Bram Fast messages today. Your daily Free allowance is exhausted across all models; switching models will not add more messages.
            <div className="mt-1"><Link href="/pricing" className="text-purple-400 hover:text-purple-300 font-semibold underline underline-offset-2">Upgrade to Standard or Pro <span aria-hidden="true">→</span></Link></div>
          </div>
          <button type="button" aria-label="Dismiss Bram Fast limit notice" onClick={() => setFastQuotaBannerVisible(false)} className="shrink-0 rounded-md px-1 text-base leading-5 text-zinc-500 hover:text-zinc-200">×</button>
        </div>}
        {planQuotaLock?.reached && <div role="alert" aria-live="assertive" className="rounded-xl border border-red-500/35 bg-red-950/35 px-3 py-3 text-xs leading-5 text-red-100 shadow-sm">
          <p className="font-semibold">
            {planQuotaLock.plan === 'free'
              ? `Daily Free limit reached (${planQuotaLock.used}/${planQuotaLock.limit} messages used across all models). Resets tomorrow, or upgrade to Standard or Pro to keep building.`
              : planQuotaLock.plan === 'standard'
                ? `Monthly Standard limit reached (${planQuotaLock.used}/${planQuotaLock.limit} messages used). Upgrade to Pro for 1,500 messages/month and full Bram Pro access.`
                : planQuotaLock.plan === 'pro'
                  ? `Monthly Pro limit reached (${planQuotaLock.used}/${planQuotaLock.limit} messages used). Upgrade to Business for 5,000 messages/month.`
                  : planQuotaLock.plan === 'business'
                    ? `Monthly Business limit reached (${planQuotaLock.used}/${planQuotaLock.limit} messages used). Upgrade to Team for shared workspace collaboration.`
                    : `Monthly Team limit reached (${planQuotaLock.used}/${planQuotaLock.limit} shared messages used across team seats).`}
          </p>
          <p className="mt-1 text-[11px] text-red-200/75">Allowance resets {new Date(planQuotaLock.resetsAt).toLocaleString()}.</p>
          <div className="mt-2"><Link href="/pricing" className="inline-flex min-h-10 items-center font-semibold text-red-100 underline underline-offset-2 hover:text-white">
            {planQuotaLock.plan === 'free' ? 'Upgrade Plan →' : planQuotaLock.plan === 'standard' ? 'Upgrade to Pro →' : planQuotaLock.plan === 'pro' ? 'Upgrade to Business →' : planQuotaLock.plan === 'business' ? 'Upgrade to Team →' : 'Review plans →'}
          </Link></div>
        </div>}
        <label className="sr-only" htmlFor="bram-message-input">Message Bram</label>
        {skillSlashOpen && <SkillSlashPicker query={skillSlashQuery} onSelect={(skill) => {
          const nextValue = input.replace(/(?:^|\s)\/[a-z0-9-]*$/i, (match) => (match.startsWith(" ") ? " " : "") + "/" + skill.name + " ");
          setInput(nextValue);
          setSkillSlashOpen(false);
          setSkillSlashQuery("");
        }} />}
        {dictationActive ? (
          <div className="flex min-h-11 items-center gap-3 rounded-xl border border-red-400/20 bg-red-500/[.06] px-3 py-2" role="status" aria-live="polite">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-400" />
            <span className="min-w-0 flex-1 text-xs font-semibold text-zinc-200">
              {recording ? "Recording" : "Finishing"} {Math.floor(dictationElapsed / 60).toString().padStart(2, "0")}:{(dictationElapsed % 60).toString().padStart(2, "0")}
            </span>
            <button type="button" onClick={cancelDictation} disabled={!recording} aria-label="Cancel dictation" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:bg-white/10 disabled:opacity-40"><X size={15}/></button>
            <button type="button" onClick={stopRecording} disabled={!recording} aria-label="Finish dictation" className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--gold)] text-black disabled:opacity-40"><CheckCircle2 size={15}/></button>
          </div>
        ) : (
          <textarea
            id="bram-message-input"
            value={input}
            rows={1}
            disabled={Boolean(planQuotaLock?.reached)}
            onChange={(event) => {
              const value = event.target.value;
              setInput(value);
              const slash = /(?:^|\s)\/([a-z0-9-]*)$/i.exec(value);
              setSkillSlashOpen(Boolean(slash));
              setSkillSlashQuery(slash?.[1] || "");
              event.currentTarget.style.height = "auto";
              event.currentTarget.style.height = Math.min(event.currentTarget.scrollHeight, 180) + "px";
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && skillSlashOpen) { event.preventDefault(); setSkillSlashOpen(false); return; }
              if (event.key === "Enter" && !event.shiftKey) {
                if (skillSlashOpen) { event.preventDefault(); return; }
                event.preventDefault();
                send();
              }
            }}
            className="min-h-[44px] max-h-[180px] w-full resize-none overflow-y-auto bg-transparent px-2 py-2 text-sm leading-6 outline-none placeholder:text-zinc-500 transition-[height] duration-150 ease-out"
            placeholder="Message Bram..."
          />
        )}
        {(selectedTool || selectedAgent || workspaceMode === "work") && (
          <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
            {(selectedTool || selectedAgent) && <button type="button" onClick={() => { setSelectedTool(null); setSelectedAgent(null); }} aria-label="Remove selected tool or agent" className="inline-flex max-w-[60%] items-center gap-1 rounded-full border border-white/10 px-2 py-1 text-[10px] text-zinc-300"><Wrench size={11}/><span className="truncate">{selectedAgent ? "Agent: " + selectedAgent.name : selectedTool?.name}</span><X size={11}/></button>}
            
          </div>
        )}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
          <div className="flex min-w-0 items-center gap-1">
            <button type="button" onClick={() => setMenu((value) => !value)} aria-label="Open Bram tools" aria-expanded={menu} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#333333] bg-[#1E1E1E] text-[#F2F2F0] hover:bg-[#2A2A2A]"><Plus size={19}/></button>
            <div className="relative">
              <button type="button" onClick={() => { if (dictationActive) stopRecording(); else void openMicrophoneMenu(); }} aria-label={dictationActive ? "Finish dictation" : "Voice to text"} aria-expanded={microphoneMenuOpen} className={"flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#333333] " + (dictationActive ? "bg-red-500 text-white" : "bg-[#1E1E1E] text-[#F2F2F0] hover:bg-[#2A2A2A]")}>
                {dictationActive ? <span className="text-[10px] font-bold">STOP</span> : <Mic size={18}/>}
              </button>
              {microphoneMenuOpen && <div className="absolute bottom-[calc(100%+8px)] left-0 z-50 w-64 rounded-xl border border-white/15 bg-[#191919] p-2 shadow-2xl"><p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-zinc-500">VOICE &amp; AUDIO</p><button type="button" onClick={() => { setMicrophoneMenuOpen(false); void startVoiceInput(); }} className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs text-zinc-200 hover:bg-white/5"><Mic size={14} className="mt-0.5 shrink-0"/><span><span className="block font-medium">Audio recording</span><span className="mt-0.5 block text-[11px] text-zinc-500">Record voice to text</span></span></button><button type="button" onClick={() => { setMicrophoneMenuOpen(false); void startVoiceChat(); }} className="flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left text-xs text-zinc-200 hover:bg-white/5"><Volume2 size={14} className="mt-0.5 shrink-0"/><span><span className="block font-medium">Voice chat</span><span className="mt-0.5 block text-[11px] text-zinc-500">Speak live with Bram</span></span></button><div className="my-1 border-t border-white/10"/><p className="px-2 py-1 text-[10px] font-semibold text-zinc-500">Audio input</p><button type="button" aria-pressed={!selectedAudioDevice} onClick={() => setSelectedAudioDevice("")} className={"block w-full rounded-lg px-2 py-1.5 text-left text-[11px] " + (!selectedAudioDevice ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/5")}>Default</button>{audioDevices.filter(device => device.deviceId !== "default").map((device, index) => { const label = /speakerphone|speaker/i.test(device.label) ? "Speakerphone" : /headset|earpiece/i.test(device.label) ? "Headset earpiece" : device.label || "Microphone " + (index + 1); return <button key={device.deviceId} type="button" aria-pressed={selectedAudioDevice === device.deviceId} onClick={() => setSelectedAudioDevice(device.deviceId)} className={"block w-full truncate rounded-lg px-2 py-1.5 text-left text-[11px] " + (selectedAudioDevice === device.deviceId ? "bg-white/10 text-white" : "text-zinc-500 hover:bg-white/5")}>{label}</button>; })}</div>}
            </div>
          </div>
          <div className="flex min-w-0 shrink items-center gap-1">
            <div className="relative">
              <button type="button" onClick={() => setModelMenuOpen(value => !value)} aria-expanded={modelMenuOpen} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#333333] bg-[#1E1E1E] px-3 text-xs font-semibold text-[#F2F2F0]">{modelOptions.find(item => item.id === selectedModel)?.name || 'Auto'} · {effort === "standard" ? "Fast" : "Deep"}</button>
              {modelMenuOpen && <div className="absolute bottom-[calc(100%+8px)] right-0 z-50 w-64 rounded-2xl border border-[#333333] bg-[#1E1E1E] p-3 shadow-2xl">
                <label htmlFor="leo-model-select" className="mb-2 block text-xs font-semibold text-[#A8A8A8]">Model</label>
                <div className="space-y-1" role="listbox" aria-label="Bram models">
                  {modelOptions.map((item) => <button key={item.id} type="button" role="option" aria-selected={selectedModel === item.id} onClick={() => {
                    if (item.locked) { setModelUpgradeOpen(true); return; }
                    setSelectedModel(item.id);
                    setModelUpgradeOpen(false);
                  }} className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs transition-colors ${selectedModel === item.id ? "bg-white/[.09] text-white" : "text-zinc-300 hover:bg-white/[.05]"}`}>
                    <span className="min-w-0 flex-1">{item.name}{item.recommended ? ' · Recommended' : ''}</span>
                    {item.badge && <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-wide ${item.locked ? "border-violet-300/20 bg-violet-300/10 text-violet-200" : "border-white/10 bg-white/[.04] text-zinc-400"}`}>{item.badge}</span>}
                    {selectedModel === item.id && <span className="text-emerald-300">✓</span>}
                  </button>)}
                </div>
                {modelUpgradeOpen && <div className="mt-2 rounded-xl border border-violet-400/20 bg-violet-400/[.06] p-3">
                  <p className="text-xs font-semibold text-zinc-100">Unlock Bram Pro for deeper multi-file reasoning &amp; architecture</p>
                  <p className="mt-1 text-[11px] leading-5 text-zinc-400">Upgrade to Standard for a limited preview, or Pro for full access.</p>
                  <div className="mt-2 flex items-center justify-between"><Link href="/pricing" className="text-xs font-semibold text-violet-300 hover:text-violet-200">View plans <span aria-hidden="true">→</span></Link><button type="button" onClick={() => setModelUpgradeOpen(false)} className="text-xs text-zinc-500">Close</button></div>
                </div>}
                <p className="mt-2 text-[11px] leading-5 text-zinc-500">{modelOptions.find(item => item.id === selectedModel)?.description || 'Best model for your task.'}</p>
                <p className="mb-2 mt-3 text-xs font-semibold text-[#A8A8A8]">Response speed</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setEffort("standard")} aria-pressed={effort === "standard"} className={`min-h-11 rounded-xl border px-3 text-sm ${effort === "standard" ? "border-[#3FD0A8] bg-[#3FD0A8]/10 text-[#3FD0A8]" : "border-[#333333] text-[#A8A8A8]"}`}>Fast</button>
                  <button type="button" onClick={() => setEffort("deep")} aria-pressed={effort === "deep"} className={`min-h-11 rounded-xl border px-3 text-sm ${effort === "deep" ? "border-[#3FD0A8] bg-[#3FD0A8]/10 text-[#3FD0A8]" : "border-[#333333] text-[#A8A8A8]"}`}>Deep</button>
                </div>
              </div>}
            </div>
            <button type="button" disabled={(!input.trim() && !pendingImages.length && !pendingDocuments.length) || loading || Boolean(planQuotaLock?.reached)} onClick={() => send()} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3FD0A8] text-[#121212] disabled:opacity-30"><Send size={17}/></button>
          </div>
        </div>
      </div>
      {menu && (
        <div className="absolute bottom-[calc(100%+10px)] left-0 z-50 w-[min(360px,calc(100vw-24px))] rounded-3xl border border-white/10 bg-[#101011]/98 p-2 shadow-2xl backdrop-blur-xl">
          <div className="border-b border-white/10 p-2"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Style</p><StylePresetSelector value={designPreset} onChange={setDesignPreset} disabled={loading}/></div>
          <div className="space-y-0.5">
            <button type="button" onClick={() => { setMenu(false); fileRef.current?.click(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 hover:bg-white/[.08]"><Paperclip size={17}/><span className="flex-1">Upload or add files</span><span className="text-[10px] text-zinc-600">Ctrl+U</span></button>
            <Link href="/app/projects" onClick={() => setMenu(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/[.08]"><Library size={17}/><span className="flex-1">Add to project</span><ChevronRight size={14} className="text-zinc-600"/></Link>
            <Link href="/integrations" onClick={() => setMenu(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/[.08]"><Github size={17}/><span className="flex-1">Add from GitHub</span><ChevronRight size={14} className="text-zinc-600"/></Link>
            <div className="my-1 border-t border-white/10"/>
            <button type="button" onClick={() => { setPlusSubmenu(plusSubmenu === "skills" ? null : "skills"); if (!toolOptions.length && !loadingToolOptions) void loadToolOptions(); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${plusSubmenu === "skills" ? "bg-white/[.1] text-white" : "text-zinc-200 hover:bg-white/[.08]"}`}><Wrench size={17}/><span className="flex-1">Skills</span><ChevronRight size={14} className="text-zinc-600"/></button>
            {plusSubmenu === "skills" && <div className="ml-7 border-l border-white/10 pl-2">{loadingToolOptions ? <p className="px-2 py-2 text-xs text-zinc-500">Loading approved skills...</p> : toolOptionsError ? <p role="alert" className="px-2 py-2 text-xs text-red-300">{toolOptionsError}</p> : <>{customAgentOptions.map((agent) => <button key={agent.id} type="button" onClick={() => { setSelectedAgent(agent); setSelectedTool(null); setMenu(false); setPlusSubmenu(null); }} className="block w-full rounded-lg px-2 py-2 text-left text-xs text-zinc-300 hover:bg-white/5">{agent.name}</button>)}{toolOptions.map((tool) => <button key={tool.name} type="button" onClick={() => { setSelectedTool(tool); setSelectedAgent(null); setMenu(false); setPlusSubmenu(null); }} className="block w-full rounded-lg px-2 py-2 text-left text-xs text-zinc-300 hover:bg-white/5">{tool.name}</button>)}<Link href="/developers/agents" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-[var(--gold)] hover:bg-white/5"><Settings2 size={13}/> Manage skills</Link></>}</div>}
            <Link href="/integrations" onClick={() => setMenu(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/[.08]"><Plug size={17}/><span className="flex-1">Connectors</span><ChevronRight size={14} className="text-zinc-600"/></Link>
            <button type="button" onClick={() => { if (["business", "unlimited"].includes((plan || "").toLowerCase())) { setInput("Create a complete design system for this project"); setMenu(false); } else setPlusSubmenu(plusSubmenu === "design" ? null : "design"); }} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${plusSubmenu === "design" ? "bg-white/[.1] text-white" : "text-zinc-200 hover:bg-white/[.08]"}`}><Palette size={17}/><span className="flex-1">Design system</span><ChevronRight size={14} className="text-zinc-600"/></button>
            {plusSubmenu === "design" && <div className="ml-7 border-l border-white/10 pl-2"><p className="px-2 py-2 text-[11px] leading-4 text-zinc-500">Design systems are available on the Business plan.</p><Link href="/pricing" onClick={() => setMenu(false)} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-[var(--gold)] hover:bg-white/5"><CreditCard size={13}/> Upgrade plan</Link></div>}
            <Link href="/plugins" onClick={() => setMenu(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/[.08]"><Puzzle size={17}/><span className="flex-1">Plugins</span><ChevronRight size={14} className="text-zinc-600"/></Link>
            <button type="button" onClick={() => { setMenu(false); void research(); }} disabled={!input.trim()} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-zinc-200 hover:bg-white/[.08] disabled:opacity-40"><Search size={17}/><span className="flex-1">Web search</span>{input.trim() && <span className="text-[10px] text-emerald-300">Ready</span>}</button>
          </div>
          <div className="hidden grid grid-cols-2 gap-1">
            {/* Tool callbacks read DOM refs only when invoked by the user's click. */}
            {tools.map(([Icon, label, action]) => (
              <button
                key={label}
                type="button"
                onClick={action}
                className="flex min-h-16 items-center gap-3 rounded-2xl px-3 text-left text-sm hover:bg-white/[.07]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[.06]">
                  <Icon size={17} />
                </span>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div className="hidden mt-2 border-t border-white/10 pt-2">
            {loadingToolOptions ? <p role="status" className="px-3 py-2 text-xs text-zinc-400">Loading your approved tools…</p>
              : toolOptionsError ? <p role="alert" className="px-3 py-2 text-xs text-red-300">{toolOptionsError}</p>
                : <div className="max-h-56 space-y-2 overflow-y-auto">
                  <div>
                    <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-500">Custom agents</p>
                    {customAgentOptions.length ? customAgentOptions.map((agent) => <button key={agent.id} type="button" onClick={() => { setSelectedAgent(agent); setSelectedTool(null); setMenu(false); }} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/[.07]">
                      <span className="block text-xs font-semibold text-zinc-200">{agent.name}</span><span className="mt-0.5 block text-[10px] text-zinc-500">{agent.description} · {agent.allowed_tools.length} approved tools</span>
                    </button>) : <p className="px-3 py-1 text-[10px] text-zinc-600">Paid Developer plan agents appear here.</p>}
                  </div>
                  <div className="border-t border-white/10 pt-1">
                    <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-500">Read-only tools</p>
                    {toolOptions.length ? toolOptions.map((tool) => <button key={tool.name} type="button" onClick={() => { setSelectedTool(tool); setSelectedAgent(null); setMenu(false); }} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/[.07]">
                      <span className="block text-xs font-semibold text-zinc-200">{tool.name}</span><span className="mt-0.5 block text-[10px] text-zinc-500">{tool.description}</span>
                    </button>) : <p className="px-3 py-1 text-[10px] text-zinc-600">No approved tools are connected.</p>}
                  </div>
                </div>}
          </div>
          <p className="px-3 pb-2 pt-2 text-[10px] text-zinc-600">
            Only capabilities connected to Braverton are shown.
          </p>
        </div>
      )}
    </div>
  );
  async function prepareVideo() {
    const prompt = input.trim();
    if (!prompt) { setError("Enter a video prompt first."); return; }
    setMenu(false);
    setError("");
    try {
      const t = await token();
      const r = await fetch("/api/generate-video?duration=5", { headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}) }, cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.available !== true) throw new Error(d.error || "Braverton could not confirm video availability. Check your plan and video service setup; no credits were charged.");
      setVideoConfirmPrompt(prompt);
      setVideoDuration(8);
      setVideoAspectRatio("landscape");
      setVideoCreditsPerSecond(Number.isSafeInteger(d.platform_credits_per_second) ? d.platform_credits_per_second : 0);
      setVideoCreditsAvailable(Number.isSafeInteger(d.platform_credits_available) ? d.platform_credits_available : 0);
      setVideoStatus("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Braverton could not check video options. Check your plan and try again.");
    }
  }
  async function generateVideo() {
    if (!videoConfirmPrompt || loading) return;
    setLoading(true);
    setError("");
    setVideoStatus("Starting the Google video task…");
    try {
      const t = await token();
      const requestId = crypto.randomUUID();
      const r = await fetch("/api/generate-video", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": requestId, ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({ prompt: videoConfirmPrompt, duration: videoDuration, aspect_ratio: videoAspectRatio, request_id: requestId }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.job_id) throw new Error(d.error || "Video generation could not be started.");
      setActiveVideoJobId(d.job_id);
      setVideoStatus(`Google task ${d.status === "processing" ? "is processing" : "is queued"}. Checking the actual provider status…`);
      setInput("");
      setVideoConfirmPrompt("");
      for (let attempt = 0; attempt < 180; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const statusResponse = await fetch(`/api/generate-video/status?job_id=${encodeURIComponent(d.job_id)}`, { headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}) }, cache: "no-store" });
        const statusData = await statusResponse.json().catch(() => ({}));
        if (!statusResponse.ok) throw new Error(statusData.error || "Video status is temporarily unavailable. The job remains tracked.");
        if (statusData.status === "completed" && statusData.video_url) {
          setMessages((m) => [...m, { role: "assistant", content: `Video generation completed. ${statusData.platform_credits_charged || 0} platform credits charged. The preview URL expires after one hour; use the secure asset link below to open a fresh URL.`, video: statusData.video_url, assetId: statusData.asset_id }]);
          if (Number.isSafeInteger(d.platform_credits_remaining)) setPlatformCredits(d.platform_credits_remaining);
          setVideoStatus("");
          setActiveVideoJobId("");
          return;
        }
        if (statusData.status === "failed" || statusData.status === "cancelled") throw new Error(statusData.error || "Video generation did not complete.");
        setVideoStatus("Google is still processing the job. This status comes from the provider; no progress percentage is estimated.");
      }
      setVideoStatus(`Automatic polling stopped after nine minutes. Job ${d.job_id} remains tracked by the server; use Check status to query the provider again. No cancel action is exposed because cancellation is not verified for this provider adapter.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Video generation failed.");
      setVideoStatus("");
    } finally {
      setLoading(false);
    }
  }
  async function refreshVideoStatus() {
    if (!activeVideoJobId) return;
    try {
      const t = await token();
      const response = await fetch(`/api/generate-video/status?job_id=${encodeURIComponent(activeVideoJobId)}`, { headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}) }, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Video status is temporarily unavailable.");
      if (data.status === "completed" && data.video_url) {
        setMessages((m) => [...m, { role: "assistant", content: `Video generation completed. ${data.platform_credits_charged || 0} platform credits charged.`, video: data.video_url, assetId: data.asset_id }]);
        setActiveVideoJobId("");
        setVideoStatus("");
      } else if (data.status === "failed" || data.status === "cancelled") {
        setError(data.error || "Video generation did not complete.");
        setActiveVideoJobId("");
        setVideoStatus("");
      } else {
        setVideoStatus(`Provider status: ${data.status || "processing"}. The job remains tracked; check again later.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Video status is temporarily unavailable.");
    }
  }
  const videoConfirmationPanel = videoConfirmPrompt ? (
    <div className="mb-3 rounded-2xl border border-white/10 bg-white/[.04] p-3 text-xs">
      <p className="font-semibold text-white">Confirm video generation</p>
      <p className="mt-1 line-clamp-3 text-zinc-400">{videoConfirmPrompt}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-zinc-400">Duration
          <select value={videoDuration} onChange={(e) => setVideoDuration(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-white/10 bg-black p-2 text-white">
            {[4,6,8].map((seconds) => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
          </select>
        </label>
        <label className="text-zinc-400">Aspect ratio
          <select value={videoAspectRatio} onChange={(e) => setVideoAspectRatio(e.target.value as "landscape" | "portrait")} className="mt-1 w-full rounded-lg border border-white/10 bg-black p-2 text-white">
            <option value="landscape">Landscape</option><option value="portrait">Portrait</option>
          </select>
        </label>
      </div>
      <p className="mt-2 text-zinc-400">Credits required: {videoCreditsPerSecond === null ? "checking availability…" : `${videoCreditsPerSecond * videoDuration}`} · available: {videoCreditsAvailable ?? "checking…"}</p>
      {videoCreditsPerSecond !== null && videoCreditsPerSecond > 0 && videoCreditsAvailable !== null && videoCreditsAvailable < videoCreditsPerSecond * videoDuration && <p className="mt-2 text-amber-300">Insufficient platform credits for this duration. Choose a shorter duration or add credits.</p>}
      <div className="mt-3 flex gap-2"><button type="button" disabled={loading || (videoCreditsPerSecond !== null && videoCreditsPerSecond > 0 && videoCreditsAvailable !== null && videoCreditsAvailable < videoCreditsPerSecond * videoDuration)} onClick={generateVideo} className="rounded-xl bg-[var(--gold)] px-3 py-2 font-semibold text-black disabled:opacity-40">Confirm and generate</button><button type="button" disabled={loading} onClick={() => setVideoConfirmPrompt("")} className="rounded-xl border border-white/10 px-3 py-2 text-white disabled:opacity-40">Cancel</button></div>
    </div>
  ) : null;
  async function openMicrophoneMenu() {
    setMicrophoneMenuOpen((open) => !open);
    if (microphoneMenuOpen) return;
    try {
      const devices = await navigator.mediaDevices?.enumerateDevices();
      setAudioDevices((devices || []).filter((device) => device.kind === "audioinput"));
    } catch {
      setAudioDevices([]);
    }
  }
  async function research() {
    const q = input.trim();
    if (!q) return;
    setMenu(false);
    void send(q, "normal", null, null, true);
  }
  async function createDownloadableDocument(index: number, message: Msg, format: "pdf" | "docx" | "txt" | "md") {
    if (!message.content.trim() || documentBusy) return;
    const operation = `${index}-${format}`;
    setDocumentBusy(operation);
    setError("");
    try {
      const t = await token();
      const response = await fetch("/api/chat/documents", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({
          session_id: sidRef.current,
          title: message.content.split(/\r?\n/).find(line => line.trim())?.replace(/^#+\s*/, "").slice(0, 100) || "Bram response",
          content: message.content,
          format,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The document could not be created.");
      const document = data.document as ChatDocument;
      setMessages(current => current.map((item, itemIndex) => itemIndex === index
        ? { ...item, documents: [...(item.documents || []), document] }
        : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The document could not be created.");
    } finally {
      setDocumentBusy("");
    }
  }
  async function shareImage(imageUrl: string, assetId: string) {
    setSharingAssetId(assetId);
    setSharedAssetStatus(null);
    try {
      if (navigator.share) {
        // Invoke the native share sheet before any asynchronous work so the click gesture is preserved.
        await navigator.share({ title: "Generated by Bram", url: imageUrl });
        setSharedAssetStatus({ id: assetId, message: "Image shared." });
        return;
      }
      await navigator.clipboard.writeText(imageUrl);
      setSharedAssetStatus({ id: assetId, message: "Image link copied!" });
    } catch {
      try {
        await navigator.clipboard.writeText(imageUrl);
        setSharedAssetStatus({ id: assetId, message: "Image link copied!" });
      } catch {
        setSharedAssetStatus({ id: assetId, message: "Sharing is unavailable in this browser." });
      }
    } finally {
      setSharingAssetId("");
    }
  }

  const localContextSettings = (
      <section className="rounded-xl border border-white/10 bg-white/[.025] p-3" aria-label="Bram local context permissions">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-xs font-semibold text-zinc-200">Local context</p><p className="mt-1 text-[11px] text-zinc-500">Date, time and timezone are shared with Bram for this request. GPS is optional.</p></div>
          <button type="button" onClick={() => void requestBrowserLocation()} disabled={locationPermissionStatus === "requesting"} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:border-[var(--gold)]/50 disabled:opacity-50">{locationPermissionStatus === "requesting" ? "Requesting permission…" : locationPermissionStatus === "granted" ? "Refresh GPS permission" : "Allow location"}</button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-zinc-500">
          <span>Device time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone || "Local timezone"} · {new Date().toLocaleString()}</span>
          <p className="text-xs text-slate-500">Device time and time zone do not require GPS. Braverton sends precise coordinates only after you grant browser location permission and enable location sharing.</p>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={localContextEnabled} onChange={event => setLocalContextEnabled(event.target.checked)} /> Include location when browser permission is granted</label>
          {locationPermissionStatus === "granted" && <span className="text-emerald-400">GPS permission granted</span>}
          {locationPermissionStatus === "denied" && <span className="text-amber-400">Location permission denied by browser</span>}
          {locationPermissionStatus === "unavailable" && <span className="text-amber-400">Location unavailable on this device</span>}
          {localLocation && <button type="button" onClick={() => { setLocalLocation(null); setLocationPermissionStatus("not_requested"); }} className="underline underline-offset-2">Clear location</button>}
        </div>
      </section>
  );

  const messagesView = (
    <div className="mx-auto w-full max-w-[760px] space-y-5">
      {workProject && <section className="rounded-xl border border-white/10 bg-white/[.025] p-3">
        <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-zinc-200">Project resources · {workProject.name}</p><span className="text-[10px] text-zinc-500">{activeProjectResources.length} saved</span></div>
        {workspaceCollectionBusy && <p className="mt-2 text-[11px] text-zinc-500">Syncing project collections…</p>}
        {workspaceCollectionError && <p role="alert" className="mt-2 text-[11px] text-amber-300">{workspaceCollectionError}</p>}
        {activeProjectResources.length > 0 ? <ul className="mt-2 space-y-1.5">{activeProjectResources.slice(0, 8).map(resource => <li key={resource.id} className="flex min-w-0 items-center justify-between gap-2 text-[11px]"><a href={resource.url} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-sky-300 underline underline-offset-2">{resource.title}</a><span className="shrink-0 text-zinc-600">{resource.source_type}</span></li>)}</ul> : <p className="mt-2 text-[11px] text-zinc-500">Research sources can be saved here from Bram&apos;s responses.</p>}
      </section>}
      {messages.map((m, i) => (
        <div
          key={i}
          className={
            m.role === "user"
              ? "w-fit max-w-[85%] ml-auto rounded-2xl break-words bg-[#2A2A2A] px-4 py-3 text-[#F2F2F0]"
              : "max-w-[92%] min-w-0 px-1 py-2 text-zinc-200"
          }
        >
          {m.role === "user" && m.selectedToolLabel && <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-black/20 bg-black/10 px-2.5 py-1 text-[11px] font-semibold"><Wrench size={12}/> {m.selectedToolLabel}</p>}
          {m.role === "assistant" && <div className="mb-2 flex items-center gap-2 text-xs">
            <span className="mr-1 font-semibold text-[#3FD0A8]">Bram</span>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(m.content)} aria-label="Copy Bram response" title="Copy" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#A8A8A8] hover:bg-white/5 hover:text-white"><Copy size={16}/></button>
            <button type="button" onClick={() => toggleMessageSpeech(i, m.content)} aria-label="Read Bram response aloud" aria-pressed={speakingMessageIndex === i} title={speakingMessageIndex === i ? "Stop reading" : "Read aloud"} className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg ${speakingMessageIndex === i ? "bg-[#3FD0A8]/15 text-[#3FD0A8]" : "text-[#A8A8A8] hover:bg-white/5 hover:text-white"}`}><Volume2 size={16}/></button>
            <button type="button" disabled={loading || !messages.slice(0, i).some(item => item.role === "user")} onClick={() => { const previous = messages.slice(0, i).reverse().find(item => item.role === "user")?.content; if (previous) void send(previous); }} aria-label="Retry response" title="Retry" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#A8A8A8] hover:bg-white/5 hover:text-white disabled:opacity-30"><RefreshCw size={15}/></button>
          </div>}
          {m.role === "assistant" && speechPlaybackError && <p className="mb-2 text-[11px] text-amber-300" role="status">{speechPlaybackError}</p>}
          {m.role === "assistant" && m.voiceTurnId && <div className="mt-2 flex items-center gap-2 text-[10px] text-zinc-500" role="status" aria-live="polite">
            <Volume2 size={12}/><span>{m.voicePlaybackState === "preparing" ? "Preparing audio…" : m.voicePlaybackState === "playing" ? "Bram is speaking" : m.voicePlaybackState === "failed" ? "Audio playback unavailable" : "Voice response ready"}</span>
            {typeof m.voiceDuration === "number" && m.voiceDuration > 0 && <span>{Math.floor(m.voiceCurrentTime || 0)}s / {Math.floor(m.voiceDuration)}s</span>}
          </div>}
          {m.role === "assistant" && m.workforceCard && <section className="mt-3 w-full max-w-[min(100%,520px)] overflow-hidden rounded-2xl border border-sky-400/20 bg-[#0c111b] p-3 shadow-[0_8px_30px_rgba(0,0,0,.18)]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0"><p className="truncate text-xs font-semibold text-white">{m.workforceCard.name}</p><p className="text-[10px] text-zinc-500">{m.workforceCard.agents.length} specialist teammates</p></div>
              <span className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-semibold ${m.workforceCard.runStatus === "working" ? "border-sky-400/20 bg-sky-400/10 text-sky-300" : m.workforceCard.runStatus === "failed" ? "border-rose-400/20 bg-rose-400/10 text-rose-300" : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"}`}>{m.workforceCard.runStatus === "working" ? "Working" : m.workforceCard.runStatus === "failed" ? "Needs attention" : m.workforceCard.runStatus === "completed" ? "Completed" : "Created"}</span>
            </div>
            <p className="mb-3 line-clamp-2 text-[11px] leading-5 text-zinc-400">{m.workforceCard.objective}</p>
            <div className="space-y-2">
              {m.workforceCard.agents.map(agent => <div key={agent.id} className="flex items-center gap-2.5 rounded-xl border border-white/[.06] bg-white/[.025] px-2.5 py-2">
                <AgentFaceAvatar seed={agent.avatar_seed} name={agent.name} size={36}/>
                <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-zinc-100">{agent.name}</p><p className="truncate text-[10px] text-zinc-500">{agent.role}</p></div>
                <span className={`text-[9px] ${agent.status === "working" ? "text-sky-300" : agent.status === "failed" ? "text-rose-300" : "text-emerald-300"}`}>{agent.status === "working" ? "Working" : agent.status === "failed" ? "Failed" : agent.status === "completed" ? "Completed" : "Available"}</span>
              </div>)}
            </div>
            {m.workforceCard.events?.length ? <div className="mt-3 space-y-1.5 border-t border-white/[.06] pt-2">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-zinc-500">Team activity</p>
              {m.workforceCard.events.slice(-3).map(event => <p key={event.id} className="text-[10px] leading-4 text-zinc-400">{event.message}</p>)}
            </div> : null}
            <p className="mt-3 text-[10px] leading-4 text-zinc-500">Mention <span className="text-sky-300">@their name</span> to direct one specialist, or <span className="text-sky-300">@team</span> for everyone. Ask Bram to add a specialist, or say “remove @Name” to remove one.</p>
            <div className="mt-3 flex items-center gap-2 border-t border-white/[.07] pt-2">
              <AgentFaceAvatar seed="bram-supervisor" name="Bram" size={30}/>
              <div className="min-w-0 flex-1"><p className="text-[10px] font-semibold text-zinc-200">Bram</p><p className="text-[9px] text-zinc-500">{m.workforceCard.runStatus === "working" ? "Supervising specialist execution" : m.workforceCard.runStatus === "completed" ? "Reviewed the team's contributions" : m.workforceCard.runStatus === "failed" ? "Reviewing an execution issue" : "Team lead · ready to coordinate"}</p></div>
              <span className={`text-[9px] ${m.workforceCard.runStatus === "working" ? "text-sky-300" : m.workforceCard.runStatus === "failed" ? "text-rose-300" : "text-emerald-300"}`}>{m.workforceCard.runStatus === "working" ? "Supervising" : m.workforceCard.runStatus === "failed" ? "Needs attention" : m.workforceCard.runStatus === "completed" ? "Reviewed" : "Ready"}</span>
            </div>
          </section>}
          {m.role === "assistant"
            ? <BramMarkdown content={m.content} onSaveCode={workProject && workManifest ? (code) => void saveAssistantCode(code) : undefined} onOpenPreview={(code) => { setWorkspaceMode("work"); const codeRequest = workProject ? "Save this source code into the correct file in my active project, verify persistence, and refresh its Live Preview." : "Create a new project from this source code, save the files, verify persistence, and open its Live Preview."; void send(codeRequest + "\n\nSource code:\n```tsx\n" + code + "\n```", "normal"); }} />
            : <div className="whitespace-pre-wrap break-words text-sm leading-6">{m.content}</div>}
          {m.role === "assistant" && m.integrationCard?.needsConnectionCard && <IntegrationDeploymentCard
            data={m.integrationCard}
            onUpdate={(next) => setMessages(current => current.map((item, itemIndex) => itemIndex === i ? { ...item, integrationCard: next } : item))}
            onDeploy={() => { if (m.integrationCard?.project?.id) { setWorkProject({ id: m.integrationCard.project.id, name: m.integrationCard.project.name }); setWorkspaceMode("work"); void send("Deploy this project now", "normal", null, null, false); } }}
          />}
          {m.images?.map(image => <a key={image.assetId} href={image.previewUrl} target="_blank" rel="noreferrer" className="mt-3 block">
            <Image src={image.previewUrl} alt={image.fileName || 'Uploaded image'} width={960} height={720} unoptimized className="max-h-72 max-w-full rounded-xl border border-white/10 object-contain" />
          </a>)}
          {m.documents?.map(document => (
            <section key={document.assetId} className="mt-3 overflow-hidden rounded-xl border border-white/10 bg-black/25">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-zinc-200"><Paperclip size={13} className="shrink-0 text-[var(--gold)]"/><span className="truncate">{document.fileName}</span></span>
                <a href={document.downloadUrl} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-[var(--gold)] hover:bg-white/5"><Download size={12}/> Download</a>
              </div>
              {document.mimeType === PDF_MIME_TYPE
                ? <iframe src={document.previewUrl} title={`Preview of ${document.fileName}`} loading="lazy" className="h-[min(55vh,520px)] w-full border-t border-white/10 bg-white"/>
                : document.previewText && <pre className="max-h-52 overflow-auto whitespace-pre-wrap border-t border-white/10 p-3 text-xs leading-5 text-zinc-400">{document.previewText}</pre>}
            </section>
          ))}
          {m.citations?.length ? <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Web sources</p>
            <ul className="space-y-2">{m.citations.map((citation, citationIndex) => <li key={`${citation.url}-${citationIndex}`} className="flex flex-wrap items-center justify-between gap-2"><a href={citation.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-all text-xs text-sky-300 underline decoration-sky-300/30 underline-offset-2 hover:text-sky-200">{citation.title || citation.url}</a>{workProject && <button type="button" disabled={savingResourceUrl === citation.url || activeProjectResources.some(item => item.url === citation.url)} onClick={() => void saveProjectResource(citation)} className="shrink-0 rounded-md border border-white/10 px-2 py-1 text-[10px] text-zinc-300 disabled:opacity-50">{activeProjectResources.some(item => item.url === citation.url) ? "Saved" : savingResourceUrl === citation.url ? "Saving…" : "Save to project"}</button>}</li>)}</ul>
          </div> : null}
          {m.role === "assistant" && /(^|\n)\s*[-*]\s+\[[ xX]\]\s+/.test(m.content) && <section className="mt-3 rounded-xl border border-[var(--gold)]/20 bg-black/25 p-3">
            <div className="mb-2 flex items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--gold)]">Architecture checklist</p><span className="text-[10px] text-zinc-500">{workProject ? (activeProjectChecklist?.items.filter(item => item.completed).length || 0) : 0}/{extractBramChecklist(m.content).length} complete</span></div>
            {extractBramChecklist(m.content).map((item, itemIndex) => {
              const saved = activeProjectChecklist?.items.find(existing => existing.id === item.id || existing.text === item.text);
              const checked = saved?.completed ?? item.completed;
              return <label key={item.id} className="flex items-start gap-2 py-1.5 text-xs leading-5 text-zinc-300"><input type="checkbox" className="mt-1 accent-[var(--gold)]" checked={checked} disabled={!workProject || workspaceCollectionBusy} onChange={event => {
                const parsed = extractBramChecklist(m.content).map((entry, index) => ({ ...entry, completed: index === itemIndex ? event.target.checked : (activeProjectChecklist?.items.find(existing => existing.id === entry.id || existing.text === entry.text)?.completed ?? entry.completed) }));
                void saveProjectChecklist("Architecture checklist", parsed);
              }}/><span>{item.text}</span></label>;
            })}
            {!workProject && <p className="mt-2 text-[10px] text-zinc-500">Create or connect a project to persist checklist progress.</p>}
            {workProject && <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/[.06] px-2.5 py-1 text-[10px] font-medium text-emerald-200"><CheckCircle2 size={12}/> Saved to {workProject.name}</span><span className="text-[10px] text-zinc-500">Project linked</span></div>}
          </section>}
          {m.role === "assistant" && m.content.trim() && /\b(?:create|make|generate|export|download|save|provide|give me)\b.{0,60}\b(?:pdf|docx|word document|document file)\b|\b(?:pdf|docx)\b.{0,40}\b(?:file|download|export)\b/i.test(messages.slice(0, i).reverse().find(item => item.role === "user")?.content || "") && <div className="mt-3 flex flex-wrap gap-2" aria-label="Requested document exports">
            {(["pdf", "docx", "txt"] as const).map(format => {
              const operation = `${i}-${format}`;
              return <button key={format} type="button" onClick={() => void createDownloadableDocument(i, m, format)} disabled={Boolean(documentBusy)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-40">
                <Download size={12}/>{documentBusy === operation ? "Creating…" : `Save as ${format.toUpperCase()}`}
              </button>;
            })}
          </div>}
          {Array.isArray(m.generatedImages) && m.generatedImages.some(image => image && typeof image.image === 'string' && typeof image.assetId === 'string') ? <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{m.generatedImages.filter(image => image && typeof image.image === 'string' && typeof image.assetId === 'string').map(image => <div key={image.assetId} className="min-w-0"><ChatGeneratedImage src={image.image} assetId={image.assetId}/><div className="mt-2 flex flex-wrap gap-2"><a href={`/api/media/${encodeURIComponent(image.assetId)}?download=1`} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/5"><Download size={13}/> Download image</a><button type="button" disabled={Boolean(sharingAssetId)} onClick={() => void shareImage(image.image, image.assetId)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-50"><Share2 size={13}/>{sharingAssetId === image.assetId ? "Sharing…" : "Share image"}</button></div></div>)}</div> : m.image && <ChatGeneratedImage src={m.image} assetId={m.assetId} />}
          {m.video && <video src={m.video} controls playsInline preload="metadata" className="mt-3 max-h-72 w-full rounded-2xl border border-white/10" aria-label="Generated video" />}
          {m.assetId && m.image && !(Array.isArray(m.generatedImages) && m.generatedImages.some(image => image && typeof image.image === "string" && typeof image.assetId === "string")) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a href={`/api/media/${encodeURIComponent(m.assetId)}?download=1`} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/5">
                <Download size={13} /> Download image
              </a>
              <button type="button" disabled={Boolean(sharingAssetId)} onClick={() => { if (m.assetId && m.image) void shareImage(m.image, m.assetId); }} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/5 disabled:opacity-50">
                <Share2 size={13} /> {sharingAssetId === m.assetId ? "Sharing…" : "Share image"}
              </button>
              {sharedAssetStatus?.id === m.assetId && <span role="status" className="text-xs text-zinc-400">{sharedAssetStatus.message}</span>}
            </div>
          )}
          {m.assetId && !m.image && <a href={`/api/media/${encodeURIComponent(m.assetId)}?download=1`} className="mt-2 inline-block text-xs text-[var(--gold)] underline">Download saved private asset</a>}
        </div>
      ))}
      {!loading && toolActivityEvents.length > 0 && (() => {
        const latest = toolActivityEvents[toolActivityEvents.length - 1];
        if (latest.event_type !== "completed" || latest.status !== "succeeded" || latest.is_error) return null;
        const name = latest.tool_name.toLowerCase();
        const label = /web_research|search/.test(name) ? "Researched live sources" : /image/.test(name) ? "Generated image" : /build|preview/.test(name) ? "Prepared preview" : /write|save_project_files/.test(name) ? "Saved project changes" : "Completed task";
        return <p className="max-w-fit px-1 py-1 text-[10px] text-zinc-500" role="status">✓ {label}</p>;
      })()}
      {loading && (
        <div className="flex max-w-fit items-center gap-3 rounded-3xl bg-black/40 p-3 text-sm text-zinc-400" role="status" aria-live="polite">
          <style jsx>{`
            @keyframes bram-thinking-dot {
              0%, 60%, 100% { transform: translateY(0); opacity: .48; }
              30% { transform: translateY(-4px); opacity: 1; }
            }
          `}</style>
          <span className="inline-flex h-3 items-center gap-[3px]" aria-hidden="true">
            <span className="h-1.5 w-1.5 rounded-full bg-current [animation:bram-thinking-dot_1s_ease-in-out_infinite] [animation-delay:0ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-current [animation:bram-thinking-dot_1s_ease-in-out_infinite] [animation-delay:140ms]" />
            <span className="h-1.5 w-1.5 rounded-full bg-current [animation:bram-thinking-dot_1s_ease-in-out_infinite] [animation-delay:280ms]" />
          </span>
          <span>{activityLabel}</span>
          {chatAbortController.current && <button type="button" onClick={stopGeneration} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-zinc-300 hover:bg-white/10">Stop</button>}
        </div>
      )}
      {offlineDraft && (
        <div className="mx-3 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-100" role="status">
          <div className="min-w-0"><p className="font-semibold">Saved offline — not submitted</p><p className="mt-1 break-words text-xs text-amber-100/70">{offlineDraft.text}</p></div>
          <div className="flex shrink-0 gap-2">
            <button type="button" disabled={!networkOnline || loading} onClick={() => { const draft = offlineDraft; const tool = toolOptions.find((item) => item.name === draft.selectedToolName); const agent = customAgentOptions.find((item) => item.id === draft.selectedAgentId); void send(draft.text, draft.mode, tool || null, agent || null); }} className="rounded-lg bg-[var(--gold)] px-3 py-2 text-xs font-bold text-black disabled:opacity-40">Send now</button>
            <button type="button" onClick={() => { setOfflineDraft(null); window.localStorage.removeItem(OFFLINE_DRAFT_KEY); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300">Discard</button>
          </div>
        </div>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-3 text-sm text-zinc-300">
          <span className="whitespace-pre-wrap break-words">{error}</span>
          {failedChatPrompt && <button type="button" onClick={() => { const prompt = failedChatPrompt; setError(""); setFailedChatPrompt(""); void send(prompt); }} className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10">Try again</button>}
        </div>
      )}
    </div>
  );
  if (full)
    return (
      <>
        <>{inputs}</>
        <div className={`leo-chat-workspace braverton-chat-ui flex ${embedded ? "h-full min-h-0" : "h-[100dvh] min-h-[480px]"} overflow-hidden bg-[#121212]`}>
          {signInPromptOpen && isGuest && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="bram-guest-signin-title"><section className="w-full max-w-md rounded-2xl border border-white/15 bg-[#151518] p-6 shadow-2xl"><div className="mb-4 flex items-center justify-between"><span className="rounded-full border border-[var(--gold)]/30 bg-[var(--gold)]/10 px-3 py-1 text-xs font-semibold text-[var(--gold)]">{guestTrialRemaining > 0 ? `${guestTrialRemaining} free message${guestTrialRemaining === 1 ? "" : "s"} left` : "Guest trial complete"}</span><button type="button" onClick={() => setSignInPromptOpen(false)} className="rounded-lg p-2 text-zinc-400 hover:bg-white/10" aria-label="Close sign-in prompt"><X size={17}/></button></div><h2 id="bram-guest-signin-title" className="text-xl font-bold text-white">Continue with Braverton</h2><p className="mt-2 text-sm leading-6 text-zinc-400">Sign in free to save your chat, generate project files, and launch live previews.</p><a href={`/auth?next=${encodeURIComponent("/app")}`} className="mt-5 flex w-full items-center justify-center rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-black">Sign in free</a><button type="button" onClick={() => setSignInPromptOpen(false)} className="mt-3 w-full rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300">Continue browsing</button></section></div>}
          <aside className={`${embedded ? "hidden" : `${sidebarExpanded ? "w-[240px]" : "w-[60px]"} hidden shrink-0 flex-col border-r border-[#252525] bg-[#101010] transition-[width] duration-200 md:flex`}`}>
            <div className="flex h-14 items-center justify-between gap-2 border-b border-white/10 px-3">
              {sidebarExpanded && <div className="flex items-center gap-2"><div className="flex h-8 w-8 items-center justify-center"><CodaAvatar mood={error ? "oops" : loading ? "thinking" : messages.length === 0 ? "idle" : "default"} size={30}/></div><div><b className="text-sm">Bram</b><p className="text-[10px] text-zinc-500">Your workspace</p></div></div>}
              <button type="button" onClick={() => setSidebarOpen((value) => !value)} className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white" aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}><PanelLeftClose size={16}/></button>
            </div>
            <div className="space-y-0.5 p-2">
              <button type="button" onClick={startNewChat} title="New chat" className="flex w-full items-center gap-3 rounded-lg bg-[var(--gold)] px-3 py-2 text-left text-sm font-semibold text-black"><PlusCircle size={16}/>{sidebarExpanded && "New chat"}</button>
              <button type="button" onClick={() => { setMemoryOpen(false); }} title="Chat" className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-300 hover:bg-white/5"><MessageSquare size={16}/>{sidebarExpanded && "Chat"}</button>
            </div>
            {sidebarExpanded && <div className="px-3 pb-2 pt-3"><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-zinc-500"><History size={13}/> Chats</p><label className="mt-2 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[.025] px-2 py-1.5 text-zinc-500"><Search size={13}/><input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder="Search chats" className="min-w-0 flex-1 bg-transparent text-xs text-zinc-300 outline-none placeholder:text-zinc-600" aria-label="Search chats"/></label></div>}
            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              {chatHistory.filter((chat) => !chatSearch.trim() || chat.title.toLowerCase().includes(chatSearch.trim().toLowerCase())).length === 0 ? (sidebarExpanded && <p className="px-2 py-3 text-xs leading-5 text-zinc-600">{chatSearch ? "No matching chats." : "Your recent chats will appear here on this device."}</p>) : chatHistory.filter((chat) => !chatSearch.trim() || chat.title.toLowerCase().includes(chatSearch.trim().toLowerCase())).map((chat) => <button key={chat.id} type="button" onClick={() => void openSavedChat(chat)} title={chat.title} className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${activeChatId === chat.id ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white"}`}><MessageSquare size={14} className="shrink-0"/>{sidebarExpanded && <span className="truncate">{chat.title}</span>}</button>)}
            </div>
            <div className="space-y-1 border-t border-white/10 p-2">
              <Link href="/app/projects" title="Projects" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5"><Library size={16}/>{sidebarExpanded && "Projects"}</Link>
              <Link href="/engineering" title="Engineering workflow" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5"><Wrench size={16}/>{sidebarExpanded && "Engineering workflow"}</Link>
              <Link href="/app/artifacts" title="Artifacts" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5"><Compass size={16}/>{sidebarExpanded && "Artifacts"}</Link>
              <button type="button" onClick={() => { setSettingsOpen(true); setMemoryOpen(false); }} title="Settings" className="flex w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-sm text-zinc-300 hover:bg-white/5"><Settings2 size={16}/>{sidebarExpanded && "Settings"}</button>
              <Link href="/app/customize" title="Customize workspace" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-zinc-300 hover:bg-white/5"><Settings2 size={16}/>{sidebarExpanded && "Customize"}</Link>
              <div className="relative"><button type="button" onClick={() => setAccountMenuOpen((open) => !open)} title="Account menu" aria-expanded={accountMenuOpen} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-zinc-300 hover:bg-white/5"><UserCircle size={17}/>{sidebarExpanded && <span className="min-w-0 flex-1 truncate">{welcomeName} <span className="text-[10px] text-zinc-600">· {plan || "Free"}</span></span>}</button>{accountMenuOpen && sidebarExpanded && <div className="absolute bottom-full left-0 z-50 mb-2 w-56 rounded-xl border border-white/15 bg-[#191919] p-1.5 shadow-2xl"><p className="truncate px-2.5 py-1.5 text-[10px] text-zinc-600">{welcomeName} · {plan || "Free"}</p><Link href="/settings" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Settings</Link><Link href="/pricing" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Upgrade plan</Link><Link href="/plugins" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Apps and extensions</Link><Link href="/developers" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Learn more</Link><Link href="/api-keys" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Get API keys</Link><Link href="/support" className="block rounded-lg px-2.5 py-2 text-xs text-zinc-300 hover:bg-white/5">Get help</Link><div className="my-1 border-t border-white/10"/><button type="button" onClick={async () => { const client = getBrowserSupabase(); if (client) await client.auth.signOut(); router.push("/auth"); }} className="block w-full rounded-lg px-2.5 py-2 text-left text-xs text-red-300 hover:bg-red-500/10">Log out</button></div>}</div>
            </div>
          </aside>
          {mobileSidebarOpen && (
            <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Bram workspace navigation">
              <button type="button" className="absolute inset-0 bg-black/70" aria-label="Close workspace navigation" onClick={() => setMobileSidebarOpen(false)} />
              <aside className="absolute inset-y-0 left-0 flex w-[min(84vw,320px)] flex-col border-r border-white/10 bg-[#0b0b0d] shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 p-4">
                  <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center"><CodaAvatar mood={error ? "oops" : loading ? "thinking" : messages.length === 0 ? "idle" : "default"} size={34}/></div><div><b className="text-sm">Bram</b><p className="text-[10px] text-zinc-500">Your workspace</p></div></div>
                  <button type="button" onClick={() => setMobileSidebarOpen(false)} className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white" aria-label="Close workspace navigation"><X size={18}/></button>
                </div>
                <div className="space-y-1 p-3">
                  <button type="button" onClick={() => { startNewChat(); setMobileSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl bg-[var(--gold)] px-3 py-3 text-left text-sm font-semibold text-black"><PlusCircle size={17}/>New chat</button>
                  <button type="button" onClick={() => { setMemoryOpen(false); setMobileSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-zinc-300 hover:bg-white/5"><MessageSquare size={17}/>Chat</button>
                  <button type="button" onClick={() => { setMemoryOpen(true); void loadMemories(); setMobileSidebarOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm ${memoryOpen ? "bg-white/10 text-white" : "text-zinc-300 hover:bg-white/5"}`}><Brain size={17}/>Memory</button>
                  <button type="button" onClick={() => { setMemoryOpen(false); setMenu(true); setMobileSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-zinc-300 hover:bg-white/5"><ImageIcon size={17}/>Images & tools</button>
                </div>
                <div className="px-4 pb-2 pt-3"><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-zinc-500"><History size={13}/>Recent chats</p></div>
                <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
                  {chatHistory.length === 0 ? <p className="px-2 py-3 text-xs leading-5 text-zinc-600">Your recent chats will appear here on this device.</p> : chatHistory.map((chat) => <button key={chat.id} type="button" onClick={() => { void openSavedChat(chat); setMobileSidebarOpen(false); }} className={`mb-1 flex w-full items-center gap-2 rounded-xl px-3 py-3 text-left text-xs ${activeChatId === chat.id ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5"}`}><MessageSquare size={14} className="shrink-0"/><span className="truncate">{chat.title}</span></button>)}
                </div>
                <div className="space-y-1 border-t border-white/10 p-3">
                  <Link href="/app/projects" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><Library size={17}/>Projects</Link>
                  <Link href="/app/artifacts" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><Compass size={17}/>Artifacts</Link>
                  <button type="button" onClick={() => { setSettingsOpen(true); setMemoryOpen(false); setMobileSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-zinc-300 hover:bg-white/5"><Settings2 size={17}/>Settings</button>
                  <Link href="/app/customize" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><Settings2 size={17}/>Customize</Link>
                  <Link href="/account" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><UserCircle size={17}/>Account</Link>
                  <Link href="/pricing" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><CreditCard size={17}/>Upgrade plan</Link>
                  <Link href="/developers/agents" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/5"><Laptop size={17}/>Agent & Tool Studio</Link>
                  <button type="button" onClick={() => { setRemoteOpen(true); setMemoryOpen(false); setRemoteStatus(""); setMobileSidebarOpen(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-zinc-300 hover:bg-white/5"><Laptop size={17}/>Remote devices</button>
                </div>
              </aside>
            </div>
          )}
          <div className="leo-chat-main relative mx-auto flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0b0b0b]">
            {remoteOpen && <div className="absolute inset-0 z-40 overflow-y-auto bg-[#080809]/95 p-4 backdrop-blur-xl md:p-7"><section className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#111113] p-5 shadow-2xl md:p-7"><div className="flex items-start justify-between gap-4"><div><div className="flex items-center gap-2 text-[var(--gold)]"><Laptop size={20}/><span className="text-xs font-bold uppercase tracking-[.18em]">Bram Remote</span></div><h2 className="mt-3 text-2xl font-black">Connect your devices</h2><p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">Sign in to the same Bram account on both devices. Create a one-time code on one device, then enter it on the other. Codes expire in five minutes.</p></div><button type="button" onClick={() => setRemoteOpen(false)} aria-label="Close remote devices" className="rounded-xl border border-white/10 p-2 text-zinc-400 hover:text-white"><X size={18}/></button></div>
              <div className="mt-6 grid gap-4 md:grid-cols-2"><div className="rounded-2xl border border-white/10 bg-black/20 p-4"><h3 className="font-bold">Pair this device</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Generate a short-lived code to enter on your other signed-in device.</p><button type="button" disabled={remoteBusy} onClick={() => void createRemotePairing()} className="mt-4 w-full rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-black disabled:opacity-50">{remoteBusy ? "Please wait…" : "Generate pairing code"}</button>{remoteCode && <div className="mt-4 rounded-xl border border-[var(--gold)]/30 bg-[var(--gold)]/5 p-4 text-center"><p className="text-[10px] uppercase tracking-widest text-zinc-400">One-time pairing code</p><p className="my-2 font-mono text-2xl font-black tracking-[.22em] text-[var(--gold)]">{remoteCode}</p><button type="button" onClick={() => { void navigator.clipboard?.writeText(remoteCode); setRemoteStatus("Pairing code copied."); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-200">Copy code</button></div>}</div>
              <div className="rounded-2xl border border-white/10 bg-black/20 p-4"><h3 className="font-bold">Join a device</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Enter the code displayed on the other device. Both devices must belong to the same account.</p><form onSubmit={(event) => void claimRemotePairing(event)} className="mt-4 space-y-3"><input value={remoteClaimCode} onChange={(event) => setRemoteClaimCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 10))} inputMode="text" autoComplete="one-time-code" maxLength={10} placeholder="10-character code" className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 font-mono text-sm uppercase tracking-widest outline-none focus:border-[var(--gold)]"/><button type="submit" disabled={remoteBusy || remoteClaimCode.length !== 10} className="w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">Pair this device</button></form></div></div>
              {remoteStatus && <p role="status" aria-live="polite" className="mt-4 rounded-xl border border-white/10 bg-white/[.03] p-3 text-sm text-zinc-300">{remoteStatus}</p>}
              <div className="mt-6"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-bold">Devices and sessions</h3><button type="button" onClick={() => void loadRemotePairings()} className="text-xs text-[var(--gold)]">Refresh</button></div>{remotePairings.length === 0 ? <p className="rounded-xl border border-dashed border-white/10 p-5 text-sm text-zinc-500">No devices paired yet. Generate a code to begin.</p> : <div className="space-y-2">{remotePairings.map((pairing) => <div key={pairing.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{pairing.created_device_name}{pairing.paired_device_name ? ` ↔ ${pairing.paired_device_name}` : ""}</p><p className="mt-1 text-xs text-zinc-500">{pairing.status === "paired" ? "Connected · remote message relay available" : `Waiting for pairing · expires ${new Date(pairing.expires_at).toLocaleTimeString()}`}</p></div><div className="flex gap-2">{pairing.status === "paired" && <button type="button" onClick={() => { setRemoteSessionId(pairing.id); setRemoteEvents([]); setRemoteCursor(0); }} className={`rounded-lg px-3 py-2 text-xs font-semibold ${remoteSessionId === pairing.id ? "bg-[var(--gold)] text-black" : "border border-white/10 text-white"}`}>{remoteSessionId === pairing.id ? "Selected" : "Open relay"}</button>}<button type="button" onClick={() => void revokeRemotePairing(pairing.id)} className="rounded-lg border border-red-400/20 px-3 py-2 text-xs text-red-300">Disconnect</button></div></div>)}</div>}</div>
              {remoteSessionId && <div className="mt-6 rounded-2xl border border-[var(--gold)]/20 bg-black/20 p-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Live remote message relay</h3><p className="mt-1 text-xs text-zinc-500">Messages sent here appear on the paired device when it opens this session.</p></div><span className="rounded-full border border-emerald-500/20 px-2 py-1 text-[10px] text-emerald-300">Connected</span></div><div className="mt-4 max-h-52 space-y-2 overflow-y-auto">{remoteEvents.length === 0 ? <p className="text-xs text-zinc-600">Waiting for messages or chat handoffs from either device…</p> : remoteEvents.map((item) => <article key={item.id} className="rounded-xl border border-white/10 bg-white/[.03] p-3">{item.event_type === "chat.open" && typeof item.payload.sessionId === "string" ? <><p className="text-sm font-semibold text-zinc-200">Shared chat: {String(item.payload.title || "Bram conversation")}</p><button type="button" onClick={() => { void openSavedChat({ id: String(item.payload.sessionId), title: String(item.payload.title || "Shared Bram chat"), updatedAt: Date.now() }); setRemoteOpen(false); }} className="mt-2 rounded-lg bg-[var(--gold)] px-3 py-2 text-xs font-bold text-black">Open shared chat</button></> : <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">{item.event_type === "message" ? String(item.payload.text || "") : `[${item.event_type}]`}</p>}<p className="mt-1 text-[10px] text-zinc-600">{item.device_id} · {new Date(item.created_at).toLocaleTimeString()}</p></article>)}</div><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={remoteBusy} onClick={() => void shareCurrentChat()} className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-200 disabled:opacity-50">Share current chat</button></div><form onSubmit={(event) => void sendRemoteMessage(event)} className="mt-3 flex gap-2"><input value={remoteMessage} onChange={(event) => setRemoteMessage(event.target.value)} maxLength={4000} placeholder="Send a message to the paired device…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none focus:border-[var(--gold)]"/><button type="submit" disabled={remoteBusy || !remoteMessage.trim()} className="rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-black disabled:opacity-40"><Send size={16}/></button></form></div>}
              <p className="mt-5 text-[11px] leading-5 text-zinc-600">Security: pairing is limited to the same signed-in account; codes are one-time and expire after five minutes. Revoke a paired device to stop further access. This provides a live message relay, not unattended screen or mouse control.</p>
            </section></div>}
            <header className="flex min-h-16 items-center justify-between gap-2 border-b border-[#333333] bg-[#121212] px-2 py-2.5 sm:gap-3 sm:px-4">
              <button type="button" onClick={() => setMobileSidebarOpen(true)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[#333333] bg-[#1E1E1E] text-[#F2F2F0] md:hidden" aria-label="Open workspace menu" aria-haspopup="dialog"><Menu size={19}/></button>
              <div className="flex min-w-0 items-center gap-2"><span className="text-sm font-semibold text-zinc-100">Bram</span><span className="hidden text-xs text-zinc-500 xl:inline">Chat and live preview</span></div>
              <div className="flex shrink-0 items-center rounded-xl border border-white/10 bg-black/30 p-1 lg:hidden" role="group" aria-label="Workspace view">
                <button type="button" onClick={() => setMobileWorkspaceTab("chat")} aria-pressed={mobileWorkspaceTab === "chat"} className={`rounded-lg px-2.5 py-2 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${mobileWorkspaceTab === "chat" ? "bg-white text-neutral-950 font-semibold" : "text-zinc-400 hover:text-white"}`}>Chat</button>
                <button type="button" onClick={() => { setMobileWorkspaceTab("preview"); setPreviewUpdateAvailable(false); }} aria-pressed={mobileWorkspaceTab === "preview"} className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${mobileWorkspaceTab === "preview" ? "bg-white text-neutral-950 font-semibold" : "text-zinc-400 hover:text-white"}`}>
                  Preview
                  {previewUpdateAvailable && <span aria-label="Preview updated" title="Preview updated" className="h-1.5 w-1.5 rounded-full bg-emerald-400"/>}
                </button>
              </div>
              <button type="button" onClick={() => void startNewChat()} aria-label="New chat" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#333333] bg-[#1E1E1E] px-2.5 text-sm font-semibold text-[#F2F2F0] hover:bg-[#2A2A2A] sm:min-w-0 sm:px-3"><PlusCircle size={16}/><span className="hidden sm:inline">New chat</span></button>
            </header>
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            <div className={`min-h-0 min-w-0 flex-1 flex-col lg:flex lg:w-1/2 lg:flex-none lg:border-r lg:border-white/10 lg:pr-3 ${mobileWorkspaceTab === "chat" ? "flex" : "hidden"}`}>
            <div ref={chatScrollRef} onScroll={(event) => {
              const element = event.currentTarget;
              const distanceFromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
              const atBottom = distanceFromBottom <= 120;
              chatPinnedToBottom.current = atBottom;
              setShowJumpToLatest(distanceFromBottom > 120 && messages.length > 0);
            }} className="leo-chat-scroll relative mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto px-4 pt-2 pb-5 md:px-8 md:pt-8 md:pb-8">
              {settingsOpen ? <div className="mx-auto max-w-2xl"><div className="mb-6"><h1 className="text-2xl font-bold text-white">Settings</h1><p className="mt-1 text-sm text-zinc-400">Control the information Bram can use in your conversations.</p></div>{localContextSettings}</div> : memoryOpen ? <div className="mx-auto max-w-2xl"><div className="mb-6 flex items-start gap-3"><div className="rounded-2xl bg-[var(--gold)]/10 p-3 text-[var(--gold)]"><Brain size={22}/></div><div><h1 className="text-2xl font-bold">Bram memory</h1><p className="mt-1 text-sm text-zinc-400">Review, correct and control the context Bram keeps for your account.</p></div></div><section className="mb-5 rounded-2xl border border-white/10 bg-black/20 p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-zinc-100">Automatic memory</p><p className="mt-1 text-xs leading-5 text-zinc-400">When enabled, Bram can save clear, durable details you state in text or voice chats. Sensitive details are excluded. This does not train the AI model.</p></div><button type="button" disabled={memoryBusy} aria-pressed={memoryAutoCapture} onClick={() => void toggleMemoryAutoCapture()} className={`rounded-full px-4 py-2 text-xs font-semibold ${memoryAutoCapture ? "bg-emerald-400 text-black" : "border border-white/15 text-zinc-300"} disabled:opacity-50`}>{memoryAutoCapture ? "On" : "Off"}</button></div></section><form onSubmit={(event) => { event.preventDefault(); void addMemory(); }} className="mb-6 flex gap-2"><input value={memoryDraft} onChange={(event) => setMemoryDraft(event.target.value)} placeholder="Remember that I prefer…" maxLength={1000} className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm outline-none focus:border-[var(--gold)]"/><button disabled={memoryBusy || !memoryDraft.trim()} className="rounded-xl bg-[var(--gold)] px-4 py-3 text-sm font-bold text-black disabled:opacity-50">Save</button></form>{memoryBusy ? <p className="text-sm text-zinc-500">Loading memories…</p> : memories.length ? <div className="space-y-2">{memories.map((memory) => <article key={memory.id} className="rounded-2xl border border-white/10 bg-black/20 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0 flex-1">{editingMemoryId === memory.id ? <><textarea value={editingMemoryDraft} onChange={event => setEditingMemoryDraft(event.target.value)} maxLength={3000} rows={3} className="w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-zinc-100 outline-none focus:border-[var(--gold)]"/><div className="mt-2 flex gap-2"><button type="button" disabled={memoryBusy || !editingMemoryDraft.trim()} onClick={() => void saveMemoryEdit(memory.id)} className="rounded-lg bg-[var(--gold)] px-3 py-2 text-xs font-semibold text-black">Save changes</button><button type="button" onClick={() => { setEditingMemoryId(null); setEditingMemoryDraft(""); }} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300">Cancel</button></div></> : <p className="whitespace-pre-wrap text-sm text-zinc-200">{memory.memory}</p>}<p className="mt-2 text-[10px] uppercase tracking-wider text-zinc-600">{memory.source || "saved"}</p></div><div className="flex shrink-0 gap-1">{editingMemoryId !== memory.id && <button type="button" onClick={() => { setEditingMemoryId(memory.id); setEditingMemoryDraft(memory.memory); }} className="rounded-lg px-2 py-2 text-xs text-zinc-400 hover:bg-white/5">Edit</button>}<button type="button" onClick={() => void deleteMemory(memory.id)} className="rounded-lg p-2 text-zinc-500 hover:bg-red-500/10 hover:text-red-300" aria-label="Delete memory"><Trash size={15}/></button></div></div></article>)}</div> : <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center"><Bookmark className="mx-auto mb-3 text-zinc-500"/><p className="text-sm text-zinc-300">No saved memories yet</p><p className="mt-1 text-xs text-zinc-500">Add preferences, project context or instructions you want to keep.</p></div>}</div> : messages.length === 0 ? (
                <div className="mx-auto flex min-h-[52vh] max-w-2xl flex-col items-center justify-center gap-7 py-10 text-center">
                  <Image src="/favicon.svg" alt="Braverton" width={52} height={52} priority className="rounded-2xl shadow-lg shadow-cyan-400/10"/>
                  <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 md:text-4xl">What can I help you build?</h1>
                  <div className="flex max-w-xl flex-wrap justify-center gap-2.5">
                    <button type="button" onClick={() => void send("Build a polished, responsive website. Start with a complete working MVP and show me the live preview.")} className="rounded-full border border-white/10 bg-white/[.045] px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-violet-400/50 hover:bg-violet-400/10">Build a website</button>
                    <button type="button" onClick={() => void send("Create a responsive web app with a clear user flow and polished interface. Start with a complete working MVP.")} className="rounded-full border border-white/10 bg-white/[.045] px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-violet-400/50 hover:bg-violet-400/10">Create a web app</button>
                    <button type="button" onClick={() => void send("Generate an image. Ask me for the visual direction if anything essential is unclear.")} className="rounded-full border border-white/10 bg-white/[.045] px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-violet-400/50 hover:bg-violet-400/10">Generate an image</button>
                    <button type="button" onClick={() => void send("I want to audit a live site. Ask me for its public URL, then inspect the rendered page directly with Computer Use without web search.")} className="rounded-full border border-white/10 bg-white/[.045] px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-violet-400/50 hover:bg-violet-400/10">Audit a live site</button>
                  </div>
                </div>              ) : (
                messagesView
              )}
              {showJumpToLatest && !memoryOpen && <button type="button" onClick={() => {
                chatPinnedToBottom.current = true;
                setShowJumpToLatest(false);
                chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: "smooth" });
              }} className="sticky bottom-4 left-1/2 z-10 mx-auto mb-2 mt-2 block rounded-full border border-white/20 bg-[#242424] px-4 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#303030]">Jump to latest ↓</button>}
            </div>
            {!memoryOpen && <div className="leo-chat-composer-dock border-t border-[#252525] bg-[#0b0b0b] p-3 md:p-4"><div className="mx-auto max-w-3xl">
              {videoConfirmationPanel}
              {videoStatus && <div className="mb-2 text-xs text-zinc-400" role="status" aria-live="polite"><p>{videoStatus}</p>{activeVideoJobId && !loading && <button type="button" onClick={refreshVideoStatus} className="mt-2 rounded-lg border border-white/10 px-3 py-2 text-white">Check status</button>}</div>}
              {composer}
            </div></div>}
            </div>
            {workProject ? <div className={`min-h-0 min-w-0 flex-1 flex-col lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none ${mobileWorkspaceTab === "preview" ? "flex" : "hidden"}`}><div className="flex h-full min-h-0 flex-col bg-[#0E0E12]">
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111116] px-3 py-2.5">
                <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-violet-400">Bram workspace</p><h2 className="truncate text-sm font-semibold text-zinc-100">{workProject.name}</h2></div>
                <div className="flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-black/20 p-1" role="group" aria-label="Workspace view">
                  <button type="button" onClick={() => setWorkspacePanelView("preview")} aria-pressed={workspacePanelView === "preview"} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${workspacePanelView === "preview" ? "bg-white text-neutral-950 font-semibold" : "text-zinc-400 hover:text-white"}`}><Monitor size={13} className="mr-1 inline"/>Preview</button>
                  <button type="button" onClick={() => { setWorkspacePanelView("code"); if (!editingWorkspaceFile) { const firstFile = workManifest?.files.find(file => file.kind === "text"); if (firstFile) void openWorkspaceFile(firstFile.path); } }} aria-pressed={workspacePanelView === "code"} disabled={!workManifest?.files.some(file => file.kind === "text")} className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${workspacePanelView === "code" ? "bg-white text-neutral-950 font-semibold" : "text-zinc-400 hover:text-white"} disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/50`}><Code2 size={13} className="mr-1 inline"/>Code</button>
                </div>
              </header>
              {workspacePanelView === "preview" ? <div className="min-h-0 flex-1"><BramWorkspacePreview key={workProject.id} projectId={workProject.id} projectName={workProject.name} onSelectElement={setSelectedPreviewElement} onRequestEdit={(prompt, element) => { setSelectedPreviewElement(element); setInput(prompt); }} /></div> : <section className="grid min-h-0 flex-1 grid-cols-[minmax(125px,30%)_minmax(0,1fr)] text-zinc-200">
                <aside className="min-h-0 overflow-y-auto border-r border-white/10 bg-[#101116] p-2" aria-label="Project files">
                  <p className="px-2 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Project files</p>
                  {!workManifest && <p className="px-2 py-3 text-xs text-zinc-500">Loading saved project files…</p>}
                  {workManifest?.files.filter(file => file.kind === "text").map(file => <button key={file.path} type="button" onClick={() => void openWorkspaceFile(file.path)} disabled={workspaceFileBusy} aria-current={editingWorkspaceFile === file.path ? "page" : undefined} className={`mb-0.5 block w-full truncate rounded-md px-2 py-2 text-left text-[11px] transition ${editingWorkspaceFile === file.path ? "bg-violet-400/15 text-violet-200" : "text-zinc-400 hover:bg-white/[.06] hover:text-white"} disabled:cursor-not-allowed disabled:text-zinc-500`} title={file.path}>{file.path}</button>)}
                  {workManifest && !workManifest.files.some(file => file.kind === "text") && <p className="px-2 py-3 text-xs text-zinc-500">No text source files are saved in this project yet.</p>}
                </aside>
                <div className="flex min-h-0 min-w-0 flex-col">
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
                    <p className="min-w-0 truncate font-mono text-[11px] text-zinc-400">{editingWorkspaceFile || "Select a source file"}</p>
                    <button type="button" onClick={() => void saveWorkspaceFile()} disabled={!editingWorkspaceFile || workspaceFileBusy} className="shrink-0 rounded-md bg-[var(--gold)] px-3 py-1.5 text-[11px] font-bold text-black disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/50">{workspaceFileBusy ? "Saving…" : "Save file"}</button>
                  </div>
                  {editingWorkspaceFile ? <textarea aria-label={`Source code: ${editingWorkspaceFile}`} value={workspaceFileContent} onChange={event => { setWorkspaceFileContent(event.target.value); setWorkspaceFileDirty(true); }} spellCheck={false} autoCapitalize="off" autoCorrect="off" className="min-h-0 flex-1 resize-none bg-[#090b10] p-4 font-mono text-[12px] leading-6 text-zinc-200 outline-none selection:bg-violet-500/30" /> : <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-zinc-500">{workspaceFileBusy ? "Opening source file…" : "Choose a file to inspect and edit the actual saved project source."}</div>}
                  <div className="shrink-0 border-t border-white/10 px-3 py-2 text-[10px] text-zinc-500">Edits save to this project&apos;s workspace source. Preview uses the same project.</div>
                </div>
              </section>}
            </div></div> : <aside aria-label="Project preview" className={`min-h-0 min-w-0 flex-1 flex-col border-l border-white/10 bg-[#0E0E12] text-zinc-400 lg:flex lg:w-1/2 lg:min-w-[440px] lg:flex-none ${mobileWorkspaceTab === "preview" ? "flex" : "hidden"}`}><header className="flex items-center justify-between border-b border-[#333333] bg-[#1E1E1E] px-3 py-3"><span className="text-xs text-zinc-500">Live preview</span><div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-violet-400">Live workspace</p><h2 className="text-sm font-semibold text-zinc-200">Project preview</h2></div><span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-zinc-500">Waiting for project</span></header><div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4"><div className="max-w-sm text-center"><div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white/[.06] text-zinc-400"><Monitor size={21}/></div><h3 className="mt-3 text-sm font-semibold text-zinc-200">Your preview will appear here</h3><p className="mt-2 text-xs leading-5 text-zinc-500">No project in this session yet — describe what you want to build in Chat to generate a live preview.</p></div></div><footer className="border-t border-white/10 bg-[#111116] px-3 py-2 text-[10px] text-zinc-500">No project is connected yet · Nothing has been deployed</footer></aside>}
            </div>
            {voiceOpen && (
              <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xl">
                <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#101011] p-6 text-center shadow-2xl">
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-[var(--gold)]/30 bg-[var(--gold)]/10 shadow-[0_0_45px_rgba(232,190,94,0.12)]">
                    <div className="h-14 w-14 animate-pulse rounded-full bg-[var(--gold)]/60 blur-sm shadow-[0_0_30px_rgba(232,190,94,0.7)]" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-[var(--gold)]" aria-live="polite">{voiceStatus === "Listening" || voiceStatus === "Thinking" || voiceStatus === "Speaking" ? `${voiceStatus}…` : voiceStatus}</p>
                  <h2 className="mt-2 text-2xl font-black">Bram Voice</h2>
                  {voiceCaption && <p className="mx-auto mt-2 max-h-16 max-w-sm overflow-y-auto text-xs leading-5 text-zinc-300" aria-live="polite">{voiceCaption}</p>}
                  {voiceAwaitingTap && <button type="button" onClick={() => { setVoiceAwaitingTap(false); setVoiceCaption(""); void captureHandsFreeVoiceTurn(); }} className="mt-4 rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"><Mic size={14} className="mr-2 inline-block" /> Tap mic to speak</button>}
                  <div className="mt-6 flex items-center justify-center gap-2">
                    <label className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-zinc-400">
                      <Settings2 size={14} />
                      <select
                        value={voice}
                        onChange={(e) => setVoice(e.target.value)}
                        className="bg-transparent outline-none"
                        disabled={voiceLocked}
                      >
                        {["Kore", "Puck", "Charon", "Fenrir", "Aoede"].map((v) => (
                          <option key={v} value={v} className="bg-black">
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="mt-7 flex justify-center gap-3">
                    {!voiceFallbackMode && <button
                      onClick={toggleMute}
                      className="rounded-xl border border-white/10 px-4 py-3 text-sm"
                    >
                      {muted ? "Unmute" : "Mute"}
                    </button>}
                    <button
                      onClick={endVoiceChat}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-4 py-3 text-sm font-bold text-white"
                    >
                      <X size={16} /> End Voice Chat
                    </button>
                  </div>
                  <audio ref={audio} autoPlay />
                </div>
              </div>
            )}
          </div>
        </div>
      </>
    );
  return (
    <>
      {inputs}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--gold)] text-black shadow-2xl"
          aria-label="Open Bram chat"
          aria-haspopup="dialog"
          aria-expanded={false}
        >
          <Bot aria-hidden="true" />
        </button>
      )}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 flex h-[min(720px,calc(100vh-88px))] w-[min(430px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0b0b0c] shadow-2xl">
          <header className="flex items-center justify-between border-b border-white/10 p-4">
            <div className="flex items-center gap-2">
              <Bot size={18} />
              <b>BRAM</b>
              {platformCredits !== null && <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-zinc-400" aria-live="polite">{platformCredits} platform credits</span>}
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close Bram">
              <X size={18} />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto p-4">{messagesView}</div>
          <div className="border-t border-white/10 p-3">
{videoConfirmationPanel}
            {videoStatus && <div className="mb-2 text-xs text-zinc-400" role="status" aria-live="polite"><p>{videoStatus}</p>{activeVideoJobId && !loading && <button type="button" onClick={refreshVideoStatus} className="mt-2 rounded-lg border border-white/10 px-3 py-2 text-white">Check status</button>}</div>}
            {composer}
          </div>
        </div>
      )}
    </>
  );
}

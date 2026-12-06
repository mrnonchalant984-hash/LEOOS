"use client";

import { useSearchParams } from "next/navigation";
import { LEOWidget } from "@/components/LEOWidget";

const intentPrompts: Record<string, string> = {
  projects: "Show my existing projects and help me open or manage one.",
  engineering: "Plan and run the engineering workflow for my project here in Bram. Keep discovery, architecture, implementation, testing, configuration, preview and deployment in this chat.",
  automation: "Help me create or manage an automation workflow here in Bram. Ask for the goal and configure the workflow through the connected backend.",
  ide: "Open the code editor and project preview in this Bram workspace. Keep file editing, build, test, terminal-safe checks and GitHub actions connected to this chat.",
  "create-project": "I want to create a new project. Help me define it and create the project in this Bram workspace.",
  import: "I want to import an existing project. Help me import it from GitHub or a ZIP file into this Bram workspace.",
};

export function AppWorkspaceEntry() {
  const params = useSearchParams();
  const intent = params.get("intent") || "";
  return <LEOWidget full initialSessionId={params.get("session_id") || ""} initialProjectId={params.get("project_id") || ""} initialProjectName={params.get("project_name") || ""} initialPrompt={intentPrompts[intent] || ""} />;
}

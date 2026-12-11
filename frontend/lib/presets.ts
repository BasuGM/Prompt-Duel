import type { Snapshot } from "./types";

export type Preset = Snapshot & {
  id: "support" | "jira" | "release";
  label: string;
};

export const presets: readonly Preset[] = [
  {
    id: "support",
    label: "Support reply",
    input: "My package says delivered, but it isn't here. I need it by Friday.",
    promptA: "Write a friendly customer support reply.",
    promptB:
      "Acknowledge the Friday deadline, ask one clarifying question, and suggest one immediate next step. Avoid promising a replacement or a delivery date.",
  },
  {
    id: "jira",
    label: "Jira ticket",
    input:
      "login broken sometimes on safari after the redesign. users get stuck on the redirect. happened to me twice yesterday. also the error message is blank. p1 maybe? not sure. related to the auth change in march.",
    promptA: "Rewrite this note as a Jira ticket with a summary, context, and acceptance criteria.",
    promptB:
      "Turn this note into a Jira ticket. Keep the summary under 80 characters, list only acceptance criteria that are observable in the note, and do not add scope the note does not mention.",
  },
  {
    id: "release",
    label: "Release notes",
    input:
      "AUTH-442 fix safari redirect loop after login. ERRMSG-19 show a real message when session refresh fails instead of a blank page. internal only: migrated session store to redis, no user-visible change.",
    promptA: "Write customer-facing release notes.",
    promptB:
      "Write release notes for customers. Lead with what the user can do now, drop internal ticket ids and internal-only changes, and keep it under 120 words.",
  },
];

export const openingPreset = presets[0];

import { createFileRoute } from "@tanstack/react-router";

// _chat owns FarmManorPage so Settings and Usage modals keep camera and view state mounted.
export const Route = createFileRoute("/_chat/farm")({});

import { createFileRoute } from "@tanstack/react-router";

import { FarmManorPage } from "../farm/FarmManorPage";

export const Route = createFileRoute("/_chat/farm")({
  component: FarmManorPage,
});

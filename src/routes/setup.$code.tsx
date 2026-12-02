import { createFileRoute } from "@tanstack/react-router";
import { GameSetup } from "@/components/game/GameSetup";

export const Route = createFileRoute("/setup/$code")({
  head: ({ params }) => ({ meta: [
    { title: `Förbered ${params.code} – På Spåret` },
    { name: "description", content: "Välj stad, inställningar och ledtrådar innan väntrummet öppnas." },
    { property: "og:title", content: "På Spåret – förbered spelet" },
    { property: "og:description", content: "Välj stad och förbered ledtrådarna för ditt spel." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "robots", content: "noindex" },
  ] }),
  component: SetupPage,
});

function SetupPage() {
  const { code } = Route.useParams();
  return <GameSetup code={code.toUpperCase()} />;
}
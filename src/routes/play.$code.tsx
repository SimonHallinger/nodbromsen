import { createFileRoute } from "@tanstack/react-router";
import { PlayScreen } from "@/components/game/PlayScreen";

export const Route = createFileRoute("/play/$code")({
  head: ({ params }) => ({
    meta: [
      { title: `Spela ${params.code} – Nödbromsen` },
      { name: "description", content: "Gå med i Nödbromsen från mobilen och dra i bromsen när ni vet resmålet." },
      { property: "og:title", content: "Nödbromsen – gå med" },
      { property: "og:description", content: "Gå med från mobilen och dra i nödbromsen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlayPage,
});

function PlayPage() {
  const { code } = Route.useParams();
  return <PlayScreen code={code.toUpperCase()} />;
}

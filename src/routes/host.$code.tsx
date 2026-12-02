import { createFileRoute } from "@tanstack/react-router";
import { HostScreen } from "@/components/game/HostScreen";

export const Route = createFileRoute("/host/$code")({
  head: ({ params }) => ({
    meta: [
      { title: `Värdskärm ${params.code} – På Spåret` },
      { name: "description", content: "Storskärmen för ett pågående På Spåret-spel." },
      { property: "og:title", content: "På Spåret – värdskärm" },
      { property: "og:description", content: "Storskärmen för ett pågående På Spåret-spel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HostPage,
});

function HostPage() {
  const { code } = Route.useParams();
  return <HostScreen code={code.toUpperCase()} />;
}

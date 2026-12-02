import { createFileRoute } from "@tanstack/react-router";
import { PointPlay } from "@/components/point/PointPlay";

export const Route = createFileRoute("/peka/play/$code")({
  head: ({ params }) => ({
    meta: [
      { title: `Spela ${params.code} – Peka på staden` },
      { name: "description", content: "Peka med mobilen mot staden och se hur nära du kom." },
      { property: "og:title", content: "Peka på staden – gå med" },
      { property: "og:description", content: "Peka med mobilen mot staden och se hur nära du kom." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlayPage,
});

function PlayPage() {
  const { code } = Route.useParams();
  return <PointPlay code={code.toUpperCase()} />;
}

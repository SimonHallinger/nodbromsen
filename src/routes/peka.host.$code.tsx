import { createFileRoute } from "@tanstack/react-router";
import { PointHost } from "@/components/point/PointHost";

export const Route = createFileRoute("/peka/host/$code")({
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: `Värdskärm ${params.code} – Peka på staden` },
      { name: "description", content: "Storskärmen med jordgloben för Peka på staden." },
      { property: "og:title", content: "Peka på staden – värdskärm" },
      { property: "og:description", content: "Storskärmen med jordgloben för Peka på staden." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HostPage,
});

function HostPage() {
  const { code } = Route.useParams();
  return <PointHost code={code.toUpperCase()} />;
}

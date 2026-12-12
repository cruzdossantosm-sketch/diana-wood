import { createFileRoute } from "@tanstack/react-router";
import { FarolApp } from "@/components/farol-app";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <FarolApp />;
}

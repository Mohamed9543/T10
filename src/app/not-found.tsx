import { PollUnavailable } from "@/components/poll-unavailable";

export default function NotFound() {
  return <PollUnavailable reason="missing" code="?" />;
}

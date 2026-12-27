import { Conversation } from "../../chat-panel";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props) {
  const { username } = await params;
  return { title: `Chat with @${username}` };
}

export default async function ConversationPage({ params }: Props) {
  const { username } = await params;
  // Loads through /api/chat/conversations, which checks who may read it.
  return <Conversation key={username} username={username} />;
}

import { LearningContentDetailPage } from "@/components/content/LearningContentPages";

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <LearningContentDetailPage
      kind="books"
      id={id}
    />
  );
}

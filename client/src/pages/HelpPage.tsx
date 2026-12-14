import { useParams } from 'react-router-dom';
import { GuideExperience } from '@/components/guide/GuideExperience';

/**
 * راهنما / Wiki — the standalone version of the same interactive manual
 * used inside settings. Content, search and motion live in one component.
 */
export function HelpPage() {
  const { articleId } = useParams();

  return <GuideExperience articleId={articleId} standalone />;
}

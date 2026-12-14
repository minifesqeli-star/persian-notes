import { useParams } from 'react-router-dom';
import { GuideExperience } from '@/components/guide/GuideExperience';
import { useApp } from '@/store/AppProvider';

export function HelpPage() {
  const { articleId } = useParams();
  const { user } = useApp();
  return <GuideExperience articleId={articleId} signedIn={!!user} />;
}

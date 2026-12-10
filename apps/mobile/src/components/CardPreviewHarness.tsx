import PhoneFrame from './PhoneFrame';
import ProjectCardsScreen from './ProjectCardsScreen';
import { useProjectCards } from '../lib/useProjectCards';

export default function CardPreviewHarness() {
  const projects = useProjectCards('offline-revision-preview', 'Asia/Karachi');
  const backToPreview = () => { window.location.search = ''; };
  return <PhoneFrame>
    <ProjectCardsScreen projects={projects} today="2026-12-10"
      onHome={backToPreview} onAgenda={backToPreview} />
  </PhoneFrame>;
}

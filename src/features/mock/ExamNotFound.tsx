import { Link } from 'react-router-dom';
import { btn } from '../../ui/btn';
import { Empty } from '../../ui/Empty';
import { Page } from '../../ui/Page';

/** For a link to an exam this device does not have, on any of an exam's screens. */
export function ExamNotFound() {
  return (
    <Page title="Exam not found">
      <Empty icon="mock" title="This exam is not on this device" text="It may have been removed, or made on another device.">
        <Link className={btn.primary} to="/mock">
          Back to Mock exams
        </Link>
      </Empty>
    </Page>
  );
}

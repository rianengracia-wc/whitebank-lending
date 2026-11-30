import { ApplicationForm } from '../../../components/applications/application-form';
import { requireAction } from '../../../lib/shared/session';

export const metadata = { title: 'New application' };

export default async function NewApplicationPage() {
  await requireAction('create_application');
  return <ApplicationForm />;
}

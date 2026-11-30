import { ApplicationForm } from '../../../components/applications/application-form';
import { requireUser } from '../../../lib/shared/session';

export const metadata = { title: 'New application' };

export default async function NewApplicationPage() {
  await requireUser();
  return <ApplicationForm />;
}

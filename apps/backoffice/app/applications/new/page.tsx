import { ApplicationForm } from '../../../components/application-form';
import { requireUser } from '../../../lib/session';

export const metadata = { title: 'New application' };

export default async function NewApplicationPage() {
  await requireUser();
  return <ApplicationForm />;
}

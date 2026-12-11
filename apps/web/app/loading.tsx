import { LoadingState } from '@1press/ui';
import s from './loading.module.css';

export default function Loading() {
  return (
    <div className={s.loading} role="status">
      <LoadingState size={140} />
      <span className="visually-hidden">Loading</span>
    </div>
  );
}

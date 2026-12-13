import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DangerTriangleIcon, UserPlusIcon, UsersGroupRoundedIcon } from '@/components/icons';
import { groupsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { Badge, Button, ButtonWithSpinner, Skeleton } from '@/components/ui';
import { CONTENT_POLICY_LABELS, JOIN_POLICY_LABELS, type GroupInvitePreview } from '@/types';
import { faDigits } from '@/utils/fa';

/**
 * لینک دعوت → صفحه پیوستن — the landing page a shared /groups/join/:token
 * link opens. Shows ONLY the group's public card (name/avatar/description),
 * never its notes; the server re-validates the token on preview AND join.
 */
export function JoinGroupPage() {
  const { token = '' } = useParams();
  const { toast } = useApp();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<GroupInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { preview: p } = await groupsApi.invitePreview(token);
      setPreview(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const join = async () => {
    if (joining) return;
    setJoining(true);
    try {
      const { group, alreadyMember } = await groupsApi.joinByInvite(token);
      toast(
        alreadyMember ? 'شما هم‌اکنون عضو این گروه هستید.' : `به گروه «${group.name}» پیوستید.`,
        'success'
      );
      navigate(`/groups/${group.id}`);
    } catch (e) {
      toast('پیوستن به گروه ناموفق بود: ' + (e as Error).message, 'error');
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-4 sm:p-6" aria-busy="true">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-10 rounded-xl" />
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="mx-auto max-w-lg p-4 sm:p-6" role="alert">
        <div className="pn-glass-panel space-y-3 rounded-2xl p-6 text-center shadow-card">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ink-100 text-2xl dark:bg-surface-3" aria-hidden="true">
            <DangerTriangleIcon className="h-6 w-6 text-amber-500" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-bold text-ink-900 dark:text-ink-100">این لینک دعوت قابل استفاده نیست</h1>
          <p className="text-sm leading-6 text-ink-500 dark:text-ink-400">{error ?? 'لینک دعوت معتبر نیست یا حذف شده است.'}</p>
          <p className="text-xs text-ink-400">از کسی که لینک را برایتان فرستاد بخواهید لینک تازه‌ای بسازد.</p>
          <Link to="/groups" className="inline-block">
            <Button variant="secondary">بازگشت به گروه‌های من</Button>
          </Link>
        </div>
      </div>
    );
  }

  const { group, alreadyMember } = preview;

  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6">
      <div className="pn-glass-panel overflow-hidden rounded-2xl shadow-card">
        {/* accent strip carries the group's chosen color — same language
            as the group page header */}
        <div className="h-1.5 w-full" style={{ background: group.accentColor ?? 'linear-gradient(135deg,#7c3aed 0%,#2563eb 100%)' }} />
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <GroupAvatar name={group.name} avatar={group.avatar} className="h-20 w-20" rounded="rounded-2xl" />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">{group.name}</h1>
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-ink-500 dark:text-ink-400">
              <span className="inline-flex items-center gap-1">
                <UsersGroupRoundedIcon aria-hidden="true" className="h-4 w-4" />
                {faDigits(group.memberCount)} عضو
              </span>
              <Badge tone="neutral">{JOIN_POLICY_LABELS[group.joinPolicy]}</Badge>
              <Badge tone="neutral">{CONTENT_POLICY_LABELS[group.contentPolicy]}</Badge>
            </p>
          </div>
          {group.description && (
            <p className="max-w-sm text-sm leading-6 text-ink-600 dark:text-ink-300">{group.description}</p>
          )}

          <div className="mt-2 w-full">
            {alreadyMember ? (
              <ButtonWithSpinner type="button" loading={joining} onClick={() => void join()} className="w-full">
                ورود به گروه
              </ButtonWithSpinner>
            ) : (
              <ButtonWithSpinner type="button" loading={joining} onClick={() => void join()} className="w-full">
                <UserPlusIcon className="h-4 w-4" aria-hidden="true" />
                عضویت در گروه
              </ButtonWithSpinner>
            )}
            <Link to="/groups" className="mt-2 inline-block w-full">
              <Button variant="ghost" className="w-full">فعلاً نه</Button>
            </Link>
          </div>
          <p className="text-[0.6875rem] leading-5 text-ink-400">
            با پیوستن، نام شما در فهرست اعضا دیده می‌شود و می‌توانید {group.contentPolicy === 'public' ? 'جزوه‌های عمومی' : 'جزوه‌های گروهی'} را ببینید.
          </p>
        </div>
      </div>
    </div>
  );
}

export default JoinGroupPage;

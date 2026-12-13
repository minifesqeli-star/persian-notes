import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { groupsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { CreateGroupModal } from '@/components/groups/CreateGroupModal';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { extractInviteToken } from '@/components/groups/GroupInvitePanel';
import { Button, EmptyState, Skeleton, PageTitle } from '@/components/ui';
import { GROUP_ROLE_LABELS, type Group, type GroupInvitation } from '@/types';
import { faDigits, relativeTime } from '@/utils/fa';

/**
 * My Groups — groups where the CURRENT user holds an ACTIVE membership
 * (server-filtered; the client only renders). Above them sit the user's
 * PENDING invitations (دعوت‌نامه‌های من) with accept/decline, and a paste-a-
 * link entry for /groups/join/:token. Local page state keeps group data OUT
 * of the global store so editor pages never rerender for it (§20).
 */
export function GroupsPage() {
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const [groups, setGroups] = useState<Group[]>([]);
  const [invitations, setInvitations] = useState<GroupInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ groups: list }, { invitations: invites }] = await Promise.all([
        groupsApi.list(),
        groupsApi.myInvitations(),
      ]);
      setGroups(list);
      setInvitations(invites);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const respond = async (inv: GroupInvitation, accept: boolean) => {
    if (respondingId) return;
    if (!accept && !window.confirm(`دعوت‌نامه گروه «${inv.name}» رد شود؟`)) return;
    setRespondingId(inv.groupId);
    try {
      await groupsApi.respondInvitation(inv.groupId, accept);
      if (accept) {
        toast(`به گروه «${inv.name}» پیوستید.`, 'success');
        navigate(`/groups/${inv.groupId}`);
      } else {
        toast('دعوت‌نامه رد شد.', 'success');
        setInvitations((prev) => prev.filter((x) => x.groupId !== inv.groupId));
      }
    } catch (e) {
      toast((accept ? 'پذیرفتن دعوت' : 'رد کردن دعوت') + ' ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setRespondingId(null);
    }
  };

  const joinViaLink = () => {
    const token = extractInviteToken(linkValue);
    if (!token) {
      toast('لینک دعوت معتبر نیست. لینک کامل یا کد دعوت را وارد کنید.', 'error');
      return;
    }
    setLinkBusy(true);
    navigate(`/groups/join/${token}`);
  };

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6" style={{ animation: 'pn-fade-in 0.15s ease-out' }}>
      <PageTitle
        title="گروه‌های من"
        description="گروه‌هایی که در آن‌ها عضو هستید."
        actions={
          <>
            <Button variant="secondary" onClick={() => setLinkOpen((v) => !v)}>
              عضویت با لینک دعوت
            </Button>
            <Button onClick={() => setCreating(true)}>+ گروه جدید</Button>
          </>
        }
      />

      {/* ── لینک دعوت → جوین: paste a shared link (full URL or bare token) ── */}
      {linkOpen && (
        <div className="pn-glass-panel mt-4 flex flex-wrap items-end gap-2 rounded-2xl p-3 shadow-card">
          <label className="min-w-0 grow">
            <span className="mb-1.5 block text-sm font-medium text-ink-700 dark:text-ink-300">لینک دعوت</span>
            <input
              value={linkValue}
              onChange={(e) => setLinkValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && joinViaLink()}
              placeholder="https://…/groups/join/… یا کد دعوت"
              autoComplete="off"
              inputMode="url"
              className="w-full min-h-10 rounded-lg bg-transparent px-3 text-sm shadow-ring focus-visible:shadow-focus dark:bg-surface-2 dark:text-ink-100"
            />
          </label>
          <Button onClick={joinViaLink} disabled={!linkValue.trim() || linkBusy}>
            رفتن به گروه
          </Button>
        </div>
      )}

      {/* ── دعوت‌نامه‌های من — pending direct invitations ─────────────── */}
      {!loading && !error && invitations.length > 0 && (
        <section className="mt-6 space-y-2" aria-label="دعوت‌نامه‌های من">
          <h2 className="text-sm font-bold text-ink-700 dark:text-ink-300">دعوت‌نامه‌های من</h2>
          {invitations.map((inv) => (
            <div
              key={inv.groupId}
              className="pn-glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-3 shadow-card"
            >
              <GroupAvatar name={inv.name} avatar={inv.avatar} className="h-10 w-10 shrink-0" />
              <div className="min-w-0 grow">
                <p className="truncate text-sm font-semibold text-ink-900 dark:text-ink-100">{inv.name}</p>
                <p className="text-[0.6875rem] text-ink-500 dark:text-ink-400">
                  {inv.inviterName ? `${inv.inviterName} شما را دعوت کرد` : 'دعوت‌نامه عضویت'}
                  {' · '}
                  {faDigits(inv.memberCount)} عضو
                  {' · '}
                  {relativeTime(inv.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={respondingId === inv.groupId}
                  aria-label={`پذیرفتن دعوت گروه ${inv.name}`}
                  onClick={() => void respond(inv, true)}
                >
                  پذیرفتن
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={respondingId === inv.groupId}
                  aria-label={`رد کردن دعوت گروه ${inv.name}`}
                  onClick={() => void respond(inv, false)}
                >
                  رد
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}

      {loading ? (
        <div aria-busy="true" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : error ? (
        <div className="mt-6" role="alert">
          <p className="mb-3 rounded-lg bg-red-50 p-3 text-[0.8125rem] text-red-600 dark:bg-red-950 dark:text-red-400">
            بارگذاری گروه‌ها ناموفق بود: {error}
          </p>
          <Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
        </div>
      ) : groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon="◙"
            title="هنوز گروهی ندارید"
            description="با ساخت یک گروه، هم‌کلاسی‌ها و همکاران‌تان را دور هم جمع کنید — یا با لینک دعوت به گروه دیگران بپیوندید."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={() => setCreating(true)} className="mt-2">ساخت گروه</Button>
                <Button variant="secondary" onClick={() => setLinkOpen(true)} className="mt-2">عضویت با لینک</Button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <Link
              key={g.id}
              to={`/groups/${g.id}`}
              className="pn-glass-panel group flex flex-col rounded-2xl p-4 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-card-accent-hover"
            >
              <div className="flex items-center gap-3">
                <GroupAvatar name={g.name} avatar={g.avatar} className="h-11 w-11" />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-ink-900 dark:text-white">{g.name}</h3>
                  <p className="text-[0.6875rem] text-ink-500 dark:text-ink-400">
                    {g.myRole && GROUP_ROLE_LABELS[g.myRole]} · {faDigits(g.memberCount)} عضو
                  </p>
                </div>
              </div>
              {g.description && (
                <p className="mt-2 line-clamp-2 min-h-8 text-xs leading-5 text-ink-500 dark:text-ink-400">{g.description}</p>
              )}
              <div className="mt-2 border-t border-ink-100 pt-2 text-[0.6875rem] text-ink-400 dark:border-ink-800 dark:text-ink-500">
                آخرین فعالیت: {relativeTime(g.updatedAt)}
                {user && g.ownerId === user.id && <span className="mr-2 text-accent-700 dark:text-accent-300">مالک</span>}
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateGroupModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(g) => {
          toast('گروه جدید آماده است.', 'success');
          navigate(`/groups/${g.id}`);
        }}
      />
    </div>
  );
}

export default GroupsPage;

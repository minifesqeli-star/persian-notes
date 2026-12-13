import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { groupsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { GroupOverviewPanel } from '@/components/groups/GroupOverviewPanel';
import { GroupMembersPanel } from '@/components/groups/GroupMembersPanel';
import { GroupSettingsPanel } from '@/components/groups/GroupSettingsPanel';
import { GroupInvitePanel } from '@/components/groups/GroupInvitePanel';
import { GroupNotesPanel } from '@/components/groups/GroupNotesPanel';
import { GroupProposalsPanel } from '@/components/groups/GroupProposalsPanel';
import { Button, Skeleton } from '@/components/ui';
import { UserPlusIcon } from '@/components/icons';
import { faDigits } from '@/utils/fa';
import { GROUP_ROLE_LABELS, type Group, type GroupMember, type GroupRole } from '@/types';

const CAN: Record<string, readonly GroupRole[]> = {
  manageSettings: ['owner', 'admin'],
  manageMembers: ['owner', 'admin'],
  manageRoles: ['owner', 'admin'],
  deleteGroup: ['owner'],
  propose: ['owner', 'admin', 'reviewer', 'member'],
};

function can(roles: readonly GroupRole[] | undefined, role: GroupRole | null | undefined): boolean {
  if (!role) return false;
  return roles?.includes(role) ?? false;
}

type TabId = 'overview' | 'notes' | 'members' | 'proposals' | 'settings';
type TabDef = { id: TabId; label: string };

const BASE_TABS: TabDef[] = [
  { id: 'overview', label: 'نمای کلی' },
  { id: 'notes', label: 'جزوه‌های گروهی' },
  { id: 'members', label: 'اعضا' },
];

const SETTINGS_TAB: TabDef = { id: 'settings', label: 'تنظیمات' };

export function GroupDetailPage() {
  const { groupId = '' } = useParams();
  const { user, toast } = useApp();
  const navigate = useNavigate();
  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>('overview');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ group: g }, { members: m }] = await Promise.all([groupsApi.get(groupId), groupsApi.members(groupId)]);
      setGroup(g);
      setMembers(m);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6" aria-busy="true">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="mx-auto max-w-4xl p-4 sm:p-6" role="alert">
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-[0.8125rem] text-red-600 dark:bg-red-950 dark:text-red-400">
          {error ?? 'گروه یافت نشد.'}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
          <Link to="/groups"><Button variant="ghost">بازگشت به گروه‌ها</Button></Link>
        </div>
      </div>
    );
  }

  const isAdminUp = can(CAN.manageMembers, group.myRole);

  const tabs: TabDef[] = [
    ...BASE_TABS,
    ...(can(CAN.propose, group.myRole) ? [{ id: 'proposals' as const, label: 'پیشنهادهای ویرایش' }] : []),
    SETTINGS_TAB,
  ];
  const activeTab: TabId = tabs.some((t) => t.id === tab) ? tab : 'overview';

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6" style={{ animation: 'pn-fade-in 0.15s ease-out' }}>
      <div className="flex flex-wrap items-center gap-4">
        <span
          className="inline-flex rounded-2xl p-[3px]"
          style={group.accentColor ? { background: group.accentColor } : undefined}
        >
          <GroupAvatar
            name={group.name}
            avatar={group.avatar}
            className="h-16 w-16"
            rounded="rounded-[13px]"
          />
        </span>
        <div className="min-w-0 grow">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">{group.name}</h1>
          <p className="mt-0.5 text-sm text-ink-500 dark:text-ink-400">
            {faDigits(group.memberCount)} عضو
            {group.myRole && ` · نقش شما: ${GROUP_ROLE_LABELS[group.myRole]}`}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          aria-label={`دعوت عضو به گروه ${group.name}`}
          onClick={() => setTab('settings')}
        >
          <UserPlusIcon className="h-4 w-4" aria-hidden="true" />
          دعوت
        </Button>
        {can(CAN.deleteGroup, group.myRole) && (
          <Button
            variant="danger"
            size="sm"
            aria-label={`حذف گروه ${group.name}`}
            onClick={async () => {
              if (!window.confirm(`گروه «${group.name}» برای همیشه حذف شود؟ این عمل بازگشت‌پذیر نیست.`)) return;
              try {
                await groupsApi.remove(group.id);
                toast('گروه حذف شد.', 'success');
                navigate('/groups');
              } catch (e) {
                toast('حذف گروه ناموفق بود: ' + (e as Error).message, 'error');
              }
            }}
          >
            حذف گروه
          </Button>
        )}
      </div>

      <div className="mt-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:gap-5">
        <div
          className="flex w-full shrink-0 flex-wrap gap-1 rounded-2xl bg-black/[0.03] p-1.5 dark:bg-white/[0.04] sm:w-40 sm:flex-col sm:flex-nowrap sm:space-y-1"
          role="tablist"
          aria-label="بخش‌های گروه"
        >
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`group-tab-${t.id}`}
              aria-controls={`group-panel-${t.id}`}
              aria-selected={activeTab === t.id}
              tabIndex={activeTab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                e.preventDefault();
                const dir = e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? 1 : -1;
                const next = tabs[(i + dir + tabs.length) % tabs.length];
                setTab(next.id);
                document.getElementById(`group-tab-${next.id}`)?.focus();
              }}
              className={`w-auto flex-none whitespace-nowrap rounded-lg px-3 py-2 text-right text-[0.8125rem] font-medium transition-[background,color] duration-100 focus-visible:shadow-focus sm:w-full sm:flex-auto sm:whitespace-normal ${
                activeTab === t.id
                  ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-3 dark:text-white'
                  : 'text-ink-500 hover:bg-black/[0.04] hover:text-ink-800 dark:text-ink-400 dark:hover:bg-white/[0.06] dark:hover:text-ink-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div
          id={`group-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`group-tab-${activeTab}`}
          tabIndex={-1}
          className="min-w-0 grow"
        >
        {activeTab === 'overview' && <GroupOverviewPanel group={group} members={members} />}
        {activeTab === 'notes' && <GroupNotesPanel group={group} canCreate={true} />}
        {activeTab === 'proposals' && (
          <GroupProposalsPanel group={group} canCreate={can(CAN.propose, group.myRole)} />
        )}
        {activeTab === 'members' && (
          <GroupMembersPanel
            group={group}
            members={members}
            canManage={isAdminUp}
            canManageRoles={can(CAN.manageRoles, group.myRole)}
            currentUserId={user?.id ?? null}
            onChanged={async () => {
              try {
                const [{ group: g }, { members: m }] = await Promise.all([groupsApi.get(groupId), groupsApi.members(groupId)]);
                setGroup(g);
                setMembers(m);
              } catch (e) {
                toast('همگام‌سازی اعضا ناموفق بود: ' + (e as Error).message, 'error');
              }
            }}
          />
        )}
        {activeTab === 'settings' && (
          <div className="space-y-4">
            <GroupSettingsPanel
              group={group}
              canEdit={can(CAN.manageSettings, group.myRole)}
              onSaved={(g) => setGroup(g)}
            />
            <GroupInvitePanel group={group} />
          </div>
        )}
        </div>
      </div>
    </div>
  );
}

export default GroupDetailPage;

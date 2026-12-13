import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckIcon, CopyIcon, LinkMinimalisticIcon, TrashBinMinimalisticIcon, UserPlusIcon } from '@/components/icons';
import { groupsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { Badge, Button, ButtonWithSpinner, Field, Select } from '@/components/ui';
import { INVITE_STATUS_LABELS, type Group, type GroupInvite } from '@/types';
import { faDigits, formatDate } from '@/utils/fa';

/* the shareable URL is always built from the CURRENT origin so the same
   link works on any domain the app is deployed under (the server only
   mints tokens — it never guesses public URLs) */
function inviteUrl(token: string): string {
  return `${window.location.origin}/groups/join/${token}`;
}

/** accept a pasted full URL or a bare token; null when nothing usable */
export function extractInviteToken(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const match = text.match(/\/groups\/join\/([A-Za-z0-9_-]{8,64})/);
  if (match?.[1]) return match[1];
  if (/^[A-Za-z0-9_-]{8,64}$/.test(text)) return text;
  return null;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* clipboard API needs a secure context; fall back to a temp field */
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

const EXPIRY_CHOICES: Array<{ label: string; hours: number | null }> = [
  { label: 'بدون انقضا', hours: null },
  { label: '۱ ساعت', hours: 1 },
  { label: '۲۴ ساعت', hours: 24 },
  { label: '۷ روز', hours: 24 * 7 },
  { label: '۳۰ روز', hours: 24 * 30 },
];

const MAX_USES_CHOICES: Array<{ label: string; uses: number | null }> = [
  { label: 'نامحدود', uses: null },
  { label: '۱ نفر', uses: 1 },
  { label: '۵ نفر', uses: 5 },
  { label: '۱۰ نفر', uses: 10 },
  { label: '۲۵ نفر', uses: 25 },
  { label: '۵۰ نفر', uses: 50 },
];

/**
 * دعوت اعضا — two real mechanisms, both backed by the server:
 *   ۱) لینک دعوت: mint/copy/revoke bearer links (any active member may;
 *      plain members only see/revoke their own — server-enforced)
 *   ۲) دعوت با آیدی: sends a pending invitation the user accepts/declines
 * The panel renders the SERVER's confirmed state after every mutation.
 */
export function GroupInvitePanel({ group }: { group: Group }) {
  const { toast } = useApp();
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [expiryIdx, setExpiryIdx] = useState(0);
  const [usesIdx, setUsesIdx] = useState(0);
  const [username, setUsername] = useState('');
  const [inviting, setInviting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { invites: list } = await groupsApi.listInvites(group.id);
      setInvites(list);
    } catch (e) {
      toast('بارگذاری لینک‌های دعوت ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [group.id, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const createLink = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const { invite } = await groupsApi.createInvite(group.id, {
        expiresInHours: EXPIRY_CHOICES[expiryIdx]?.hours ?? null,
        maxUses: MAX_USES_CHOICES[usesIdx]?.uses ?? null,
      });
      setInvites((prev) => [invite, ...prev]);
      /* minting already hands over a copyable link — put it on the clipboard */
      const copied = await copyText(inviteUrl(invite.token));
      toast(copied ? 'لینک دعوت ساخته شد و کپی شد.' : 'لینک دعوت ساخته شد.', 'success');
    } catch (e) {
      toast('ساخت لینک دعوت ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const copyLink = async (invite: GroupInvite) => {
    const ok = await copyText(inviteUrl(invite.token));
    if (ok) {
      setCopiedId(invite.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === invite.id ? null : cur)), 2000);
      toast('لینک دعوت کپی شد.', 'success');
    } else {
      toast('کپی کردن ممکن نشد؛ لینک را دستی انتخاب کنید.', 'error');
    }
  };

  const revoke = async (invite: GroupInvite) => {
    if (!window.confirm('این لینک دعوت لغو شود؟ لینک‌هایی که قبلاً کپی کرده‌اید دیگر کار نمی‌کنند.')) return;
    try {
      await groupsApi.revokeInvite(group.id, invite.id);
      setInvites((prev) => prev.map((i) => (i.id === invite.id ? { ...i, revoked: true, status: 'revoked' as const } : i)));
      toast('لینک دعوت لغو شد.', 'success');
    } catch (e) {
      toast('لغو لینک دعوت ناموفق بود: ' + (e as Error).message, 'error');
    }
  };

  const inviteUser = async (e: FormEvent) => {
    e.preventDefault();
    const handle = username.trim().replace(/^@/, '').toLowerCase();
    if (!handle || inviting) return;
    setInviting(true);
    try {
      const result = await groupsApi.inviteByUsername(group.id, handle);
      if (result.status === 'already_member') {
        toast(`«${result.name}» هم‌اکنون عضو این گروه است.`, 'warning');
      } else {
        toast(`دعوت‌نامه برای «${result.name}» ارسال شد.`, 'success');
        setUsername('');
      }
    } catch (err) {
      toast('دعوت ناموفق بود: ' + (err as Error).message, 'error');
    } finally {
      setInviting(false);
    }
  };

  return (
    <section className="pn-glass-panel space-y-4 rounded-2xl p-4 shadow-card">
      <div>
        <h3 className="flex items-center gap-1.5 text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">
          <LinkMinimalisticIcon aria-hidden="true" className="h-4 w-4" />
          دعوت اعضا
        </h3>
        <p className="mt-1 text-xs leading-5 text-ink-500 dark:text-ink-400">
          با لینک دعوت یا آیدی کاربران، همکلاسی‌ها را به گروه «{group.name}» دعوت کنید.
        </p>
      </div>

      {/* ── روش اول: لینک دعوت ─────────────────────────────────────── */}
      <div className="space-y-2.5 border-t border-black/5 pt-3 dark:border-white/5">
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label="انقضای لینک"
            value={String(expiryIdx)}
            onChange={(e) => setExpiryIdx(Number(e.target.value))}
            className="w-auto min-w-32"
          >
            {EXPIRY_CHOICES.map((c, i) => (
              <option key={c.label} value={i}>{c.label}</option>
            ))}
          </Select>
          <Select
            label="سقف استفاده"
            value={String(usesIdx)}
            onChange={(e) => setUsesIdx(Number(e.target.value))}
            className="w-auto min-w-32"
          >
            {MAX_USES_CHOICES.map((c, i) => (
              <option key={c.label} value={i}>{c.label}</option>
            ))}
          </Select>
          <ButtonWithSpinner type="button" loading={creating} onClick={() => void createLink()}>
            ساخت لینک دعوت
          </ButtonWithSpinner>
        </div>

        {loading ? (
          <p className="text-xs text-ink-400">در حال بارگذاری لینک‌ها…</p>
        ) : invites.length === 0 ? (
          <p className="text-xs text-ink-400">
            هنوز لینک دعوتی نساخته‌اید. لینک ساخته‌شده را در گروه‌های تلگرامی و کلاس‌ها به‌اشتراک بگذارید.
          </p>
        ) : (
          <ul className="space-y-2">
            {invites.map((invite) => {
              const url = inviteUrl(invite.token);
              const dead = invite.status !== 'active';
              return (
                <li
                  key={invite.id}
                  className={`rounded-xl border border-black/5 p-2.5 dark:border-white/10 ${dead ? 'opacity-60' : ''}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      readOnly
                      value={url}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label={`لینک دعوت ${INVITE_STATUS_LABELS[invite.status]}`}
                      className="min-h-9 w-full min-w-0 grow rounded-lg bg-black/[0.03] px-2.5 text-xs shadow-none dark:bg-white/[0.06] sm:w-auto"
                    />
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label="کپی لینک دعوت"
                        disabled={dead}
                        onClick={() => void copyLink(invite)}
                      >
                        {copiedId === invite.id ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
                        {copiedId === invite.id ? 'کپی شد' : 'کپی'}
                      </Button>
                      {!invite.revoked && (
                        <Button variant="danger" size="sm" aria-label="لغو لینک دعوت" onClick={() => void revoke(invite)}>
                          <TrashBinMinimalisticIcon className="h-4 w-4" />
                          لغو
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-ink-400">
                    <Badge tone={invite.status === 'active' ? 'develop' : 'neutral'}>
                      {INVITE_STATUS_LABELS[invite.status]}
                    </Badge>
                    <span>
                      {faDigits(invite.uses)}
                      {invite.maxUses !== null ? ` از ${faDigits(invite.maxUses)}` : ''} استفاده
                    </span>
                    <span>·</span>
                    <span>{invite.expiresAt ? `انقضا: ${formatDate(invite.expiresAt)}` : 'بدون انقضا'}</span>
                    <span>·</span>
                    <span>ساخته‌شده: {formatDate(invite.createdAt)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ── روش دوم: دعوت مستقیم با آیدی ───────────────────────────── */}
      <form onSubmit={inviteUser} className="space-y-2 border-t border-black/5 pt-3 dark:border-white/5">
        <Field
          label="دعوت با آیدی کاربر"
          hint="آیدی (username) کاربر را بدون @ وارد کنید؛ او دعوت‌نامه را در «گروه‌های من» می‌بیند."
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="مثلاً ali_1402"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={inviting}
              className="min-h-10 w-full min-w-0 grow rounded-lg bg-transparent px-3 text-sm shadow-ring focus-visible:shadow-focus dark:bg-surface-2 dark:text-ink-100 sm:w-auto"
            />
            <ButtonWithSpinner type="submit" loading={inviting} disabled={!username.trim()}>
              <UserPlusIcon className="h-4 w-4" aria-hidden="true" />
              ارسال دعوت‌نامه
            </ButtonWithSpinner>
          </div>
        </Field>
      </form>
    </section>
  );
}

export default GroupInvitePanel;

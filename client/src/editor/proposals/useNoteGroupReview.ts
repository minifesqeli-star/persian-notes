import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { groupsApi, proposalsApi } from '@/api/endpoints';
import {
  GROUP_ROLE_LABELS,
  type Group,
  type GroupRole,
  type Note,
  type Proposal,
  type ProposalCapabilities,
  type ProposalOperation,
  type ProposalPreview,
} from '@/types';

const ROLE_POLL_MS = 15_000;
const QUEUE_POLL_MS = 20_000;

export const GROUP_ROLE_HINTS: Record<GroupRole, string> = {
  owner: 'مالک گروه — دسترسی کامل به ویرایش، تایید پیشنهادها و مدیریت گروه.',
  admin: 'مدیر گروه — ویرایش مستقیم، تایید پیشنهادها و مدیریت اعضا.',
  reviewer: 'بازبین علمی — مطالعهٔ جزوه، ثبت پیشنهاد و تایید یا رد پیشنهادها.',
  member: 'عضو گروه — مطالعهٔ جزوه‌های گروه و ثبت پیشنهاد اصلاح.',
};

const CAN_REVIEW_ROLES = new Set<GroupRole>(['owner', 'admin', 'reviewer']);

export interface CreateProposalInput {
  operation: ProposalOperation;
  title?: string;
  description?: string;
}

export interface NoteGroupReview {
  group: Group | null;
  role: GroupRole | null;
  roleLabel: string;
  roleHint: string;
  canPropose: boolean;
  canApply: boolean;
  proposals: Proposal[] | null;
  previews: Record<string, ProposalPreview>;
  pendingCount: number;
  loading: boolean;
  refreshing: boolean;
  busyId: string | null;
  error: string | null;
  featureOff: boolean;
  groupDenied: boolean;
  refresh: () => void;
  create: (input: CreateProposalInput) => Promise<Proposal>;
  apply: (id: string) => Promise<void>;
  reject: (id: string, reason: string) => Promise<void>;
  withdraw: (id: string) => Promise<void>;
}

export function useNoteGroupReview({
  note,
  toast,
}: {
  note: Note | null;
  toast: (message: string, kind?: 'success' | 'error' | 'info' | 'warning') => void;
}): NoteGroupReview {
  const groupId = note?.groupId ? String(note.groupId) : null;
  const noteId = note?._id && note._id !== 'new' ? String(note._id) : null;

  const [group, setGroup] = useState<Group | null>(null);
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, ProposalPreview>>({});
  const [caps, setCaps] = useState<ProposalCapabilities | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [featureOff, setFeatureOff] = useState(false);
  const [groupDenied, setGroupDenied] = useState(false);

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const groupIdRef = useRef(groupId);
  groupIdRef.current = groupId;
  const noteIdRef = useRef(noteId);
  noteIdRef.current = noteId;
  const capsRef = useRef(caps);
  capsRef.current = caps;
  const featureOffRef = useRef(featureOff);
  featureOffRef.current = featureOff;

  useEffect(() => {
    setGroup(null);
    setProposals(null);
    setPreviews({});
    setCaps(null);
    setError(null);
    setFeatureOff(false);
    setGroupDenied(false);
  }, [groupId, noteId]);

  const loadGroup = useCallback(async (quiet = false) => {
    const gid = groupIdRef.current;
    if (!gid) return;
    if (!quiet) setLoading(true);
    try {
      const { group: fresh } = await groupsApi.get(gid);
      if (!aliveRef.current || groupIdRef.current !== gid) return;
      setGroup(fresh);
      setGroupDenied(false);
    } catch (e) {
      if (!aliveRef.current || groupIdRef.current !== gid) return;
      const status = (e as { status?: number }).status;
      if (status === 403 || status === 404) {
        setGroup(null);
        setGroupDenied(true);
      }
    } finally {
      if (aliveRef.current && !quiet) setLoading(false);
    }
  }, []);

  const loadProposals = useCallback(async (quiet = false) => {
    const nid = noteIdRef.current;
    if (!nid || featureOffRef.current) return;
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await proposalsApi.list({ noteId: nid });
      if (!aliveRef.current || noteIdRef.current !== nid) return;
      setProposals(res.proposals);
      setCaps(res.capabilities);
      setError(null);

      const pendingRows = res.proposals.filter((p) => p.status === 'pending').slice(0, 15);
      if (pendingRows.length > 0) {
        const settled = await Promise.allSettled(
          pendingRows.map((p) => proposalsApi.preview(p.id).then((r) => [p.id, r.preview] as const))
        );
        if (aliveRef.current && noteIdRef.current === nid) {
          const map: Record<string, ProposalPreview> = {};
          for (const item of settled) {
            if (item.status === 'fulfilled') map[item.value[0]] = item.value[1];
          }
          setPreviews(map);
        }
      } else {
        setPreviews({});
      }
    } catch (e) {
      if (!aliveRef.current || noteIdRef.current !== nid) return;
      const status = (e as { status?: number }).status;
      if (status === 404) {
        featureOffRef.current = true;
        setFeatureOff(true);
        setProposals([]);
      } else if (status !== 403) {
        setError((e as Error).message || 'دریافت پیشنهادها ممکن نشد.');
      }
    } finally {
      if (aliveRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!groupId) return;
    void loadGroup(false);
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void loadGroup(true);
    };
    const timer = window.setInterval(tick, ROLE_POLL_MS);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [groupId, loadGroup]);

  const role: GroupRole | null = group?.myStatus === 'active' ? group.myRole : null;
  const canPropose = caps ? caps.canPropose : Boolean(role);
  const canReview = caps ? caps.canReview : (role !== null && CAN_REVIEW_ROLES.has(role));

  useEffect(() => {
    if (!groupId || !noteId || groupDenied || featureOff || !role) return;
    void loadProposals(false);
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void loadProposals(true);
    };
    const timer = window.setInterval(tick, QUEUE_POLL_MS);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [groupId, noteId, groupDenied, featureOff, role, loadProposals]);

  const report = useCallback((e: unknown) => {
    const status = (e as { status?: number }).status;
    const message = status === 403
      ? 'اجازهٔ این کار را ندارید؛ نقش شما ممکن است تغییر کرده باشد.'
      : (e as Error).message || 'درخواست انجام نشد.';
    setError(message);
    toast(message, 'error');
    if (status === 403) void loadGroup(true);
    if (status === 404) {
      featureOffRef.current = true;
      setFeatureOff(true);
    }
  }, [loadGroup, toast]);

  const create = useCallback(async (input: CreateProposalInput) => {
    const nid = noteIdRef.current;
    if (!nid) throw new Error('جزوهٔ هدف مشخص نیست.');
    const baseRevision = capsRef.current?.noteRevision;
    const res = await proposalsApi.create({
      noteId: nid,
      operation: input.operation,
      title: input.title,
      description: input.description,
      baseRevision,
      /* only the revision-aware contract when a real base revision exists;
         otherwise keep the legacy call shape instead of sending a missing
         revision under contractVersion 1 */
      ...(baseRevision !== undefined
        ? {
            contractVersion: 1 as const,
            editMode: input.operation.kind === 'node.setAttrs' ? ('block' as const) : ('selection' as const),
          }
        : {}),
    });
    if (aliveRef.current) {
      setProposals((prev) => {
        const rest = (prev ?? []).filter((p) => p.id !== res.proposal.id);
        return [res.proposal, ...rest];
      });
      setError(null);
      void loadProposals(true);
    }
    return res.proposal;
  }, [loadProposals]);

  const apply = useCallback(async (id: string) => {
    setBusyId(id);
    try {
      const { proposal } = await proposalsApi.approve(id);
      if (!aliveRef.current) return;
      setProposals((prev) => prev?.map((p) => (p.id === id ? proposal : p)) ?? [proposal]);
      setError(null);
      void loadProposals(true);
    } catch (e) {
      if (aliveRef.current) report(e);
      throw e;
    } finally {
      if (aliveRef.current) setBusyId(null);
    }
  }, [report, loadProposals]);

  const reject = useCallback(async (id: string, reason: string) => {
    setBusyId(id);
    try {
      const { proposal } = await proposalsApi.reject(id, reason);
      if (!aliveRef.current) return;
      setProposals((prev) => prev?.map((p) => (p.id === id ? proposal : p)) ?? [proposal]);
      setError(null);
    } catch (e) {
      if (aliveRef.current) report(e);
      throw e;
    } finally {
      if (aliveRef.current) setBusyId(null);
    }
  }, [report]);

  const withdraw = useCallback(async (id: string) => {
    setBusyId(id);
    try {
      const { proposal } = await proposalsApi.withdraw(id);
      if (!aliveRef.current) return;
      setProposals((prev) => prev?.map((p) => (p.id === id ? proposal : p)) ?? [proposal]);
      setError(null);
    } catch (e) {
      if (aliveRef.current) report(e);
      throw e;
    } finally {
      if (aliveRef.current) setBusyId(null);
    }
  }, [report]);

  const refresh = useCallback(() => {
    void loadGroup(true);
    void loadProposals(false);
  }, [loadGroup, loadProposals]);

  const pendingCount = useMemo(
    () => (proposals ?? []).filter((p) => p.status === 'pending').length,
    [proposals]
  );

  return {
    group,
    role,
    roleLabel: role ? GROUP_ROLE_LABELS[role] : '',
    roleHint: role ? GROUP_ROLE_HINTS[role] : '',
    canPropose,
    canApply: canReview,
    proposals,
    previews,
    pendingCount,
    loading,
    refreshing,
    busyId,
    error,
    featureOff,
    groupDenied,
    refresh,
    create,
    apply,
    reject,
    withdraw,
  };
}

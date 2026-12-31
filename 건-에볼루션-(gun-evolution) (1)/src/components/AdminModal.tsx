import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GRENADE_WEAPONS, getGrenadeById, getLauncherGrenadeSpec } from '../game/grenades';
import { customGunToGunDef, getGunMagSpec } from '../game/guns';
import { AdminOverview, AdminUserSummary, AiDesignJob, net } from '../game/net';
import { getRankForXp, getRankIconUrl } from '../game/progression';
import { createStandaloneGunPreviewer, StandaloneGunPreviewer } from '../game/renderer3d';
import { CustomGunDef, ProjectileShape, ProjectileTrait } from '../game/types';

const PROJ_SHAPE_OPTIONS: Array<{ value: ProjectileShape; label: string }> = [
  { value: 'auto', label: '자동 (요청 문구 기반)' },
  { value: 'orb', label: '구체 / 에너지볼 (orb)' },
  { value: 'beam', label: '레이저 빔 (beam)' },
  { value: 'blade', label: '검기 / 칼날 (blade)' },
  { value: 'shuriken', label: '표창 / 수리검 (shuriken)' },
  { value: 'arrow', label: '화살 (arrow)' },
  { value: 'spear', label: '창 / 랜스 (spear)' },
  { value: 'star', label: '별 (star)' },
  { value: 'heart', label: '하트 (heart)' },
  { value: 'ring', label: '고리 / 링 (ring)' },
  { value: 'cube', label: '정육면체 (cube)' },
  { value: 'diamond', label: '다이아 / 결정 (diamond)' },
  { value: 'cross', label: '십자가 (cross)' },
  { value: 'spike', label: '고드름 / 가시 (spike)' },
  { value: 'rocket', label: '로켓 (rocket)' },
  { value: 'missile', label: '미사일 (missile)' },
  { value: 'grenade', label: '유탄 / 수류탄 (grenade)' },
  { value: 'custom', label: 'AI 자유 조형 (설명대로 제작)' },
];

const PROJ_SHAPE_LABELS: Record<string, string> = Object.fromEntries(
  PROJ_SHAPE_OPTIONS.map((o) => [o.value, o.label.split(' (')[0]])
);

const PROJ_TRAIT_OPTIONS: Array<{ value: ProjectileTrait; label: string }> = [
  { value: 'bounce', label: '도탄' },
  { value: 'split', label: '분열' },
  { value: 'chain', label: '연쇄 번개' },
  { value: 'burn', label: '화상' },
  { value: 'poison', label: '맹독' },
  { value: 'freeze', label: '빙결' },
  { value: 'stun', label: '기절' },
  { value: 'gravity', label: '중력 낙하' },
  { value: 'boomerang', label: '부메랑' },
  { value: 'lifesteal', label: '흡혈' },
  { value: 'vortex', label: '중력장' },
  { value: 'homing', label: '유도' },
  { value: 'pierce', label: '관통' },
  { value: 'explosive', label: '폭발' },
];

const PROJ_TRAIT_LABELS: Record<string, string> = Object.fromEntries(
  PROJ_TRAIT_OPTIONS.map((o) => [o.value, o.label])
);

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  onSelfSynced?: () => void;
}

type AdminTab = 'all' | 'online' | 'rooms' | 'banned' | 'ai-gun' | 'settings';

export const AdminModal: React.FC<AdminModalProps> = ({ open, onClose, onSelfSynced }) => {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [tab, setTab] = useState<AdminTab>('all');
  const [search, setSearch] = useState('');
  const [announceText, setAnnounceText] = useState('');
  const [coinInputs, setCoinInputs] = useState<Record<string, string>>({});
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});

  const [adminIdInput, setAdminIdInput] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPasswordInput, setAdminPasswordInput] = useState('');

  useEffect(() => {
    if (!open) return;
    void net.getAdminConfig().then((cfg) => {
      if (cfg.adminId) setAdminIdInput(cfg.adminId);
      if (cfg.adminEmail) setAdminEmailInput(cfg.adminEmail);
    });
  }, [open]);

  // AI Custom Gun Designer state (backed by persistent server jobs)
  const [targetUserId, setTargetUserId] = useState<string>('');
  const [gunName, setGunName] = useState('');
  const [gunDetails, setGunDetails] = useState('');
  const [projShape, setProjShape] = useState<ProjectileShape>('auto');
  const [projGrenadeId, setProjGrenadeId] = useState<string>('');
  const [projDetails, setProjDetails] = useState('');
  const [projTraits, setProjTraits] = useState<ProjectileTrait[]>([]);
  const [projTraitDetails, setProjTraitDetails] = useState('');
  const [designCount, setDesignCount] = useState(1);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [designAttempt, setDesignAttempt] = useState(1);
  const [draftGun, setDraftGun] = useState<CustomGunDef | null>(null);
  const [aiJobs, setAiJobs] = useState<AiDesignJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [autoGrantOnComplete, setAutoGrantOnComplete] = useState(false);
  const [autoEquipGrant, setAutoEquipGrant] = useState(true);
  const [autoSpin, setAutoSpin] = useState(true);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewerRef = useRef<StandaloneGunPreviewer | null>(null);
  const selectedJobIdRef = useRef<string | null>(null);
  selectedJobIdRef.current = selectedJobId;
  const selectedVariantIdxRef = useRef<number>(0);
  selectedVariantIdxRef.current = selectedVariantIdx;
  const rotRef = useRef<{ yaw: number; pitch: number; dragging: boolean; lastX: number; lastY: number }>({
    yaw: 0.55,
    pitch: 0.22,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const getJobGuns = (job: AiDesignJob | null | undefined): CustomGunDef[] => {
    if (!job) return [];
    if (Array.isArray(job.guns) && job.guns.length > 0) return job.guns;
    return job.gun ? [job.gun] : [];
  };

  const applyAiJobsSnapshot = useCallback((jobs: AiDesignJob[]) => {
    setAiJobs(jobs);
    const curSel = selectedJobIdRef.current;
    const matched = curSel ? jobs.find((j) => j.jobId === curSel) : null;
    if (matched) {
      const mGuns = getJobGuns(matched);
      if (matched.status === 'completed' && mGuns.length > 0) {
        const safeIdx = Math.min(selectedVariantIdxRef.current, mGuns.length - 1);
        const target = mGuns[safeIdx] || mGuns[0];
        setDraftGun((prev) => (prev && mGuns.some((g) => g.cid === prev.cid) ? prev : target));
        setDesignAttempt(matched.attempt || 1);
      } else {
        setDraftGun(null);
      }
      return;
    }
    const fallback =
      jobs.find((j) => j.status === 'running' || j.status === 'queued') ||
      jobs.find((j) => j.status === 'completed' && !j.granted && getJobGuns(j).length > 0) ||
      jobs.find((j) => j.status === 'completed' && getJobGuns(j).length > 0) ||
      null;
    if (fallback) {
      const fGuns = getJobGuns(fallback);
      setSelectedJobId(fallback.jobId);
      setSelectedVariantIdx(0);
      setDesignAttempt(fallback.attempt || 1);
      setDraftGun(fallback.status === 'completed' && fGuns[0] ? fGuns[0] : null);
    } else {
      setDraftGun(null);
    }
  }, []);

  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      const [res, jobsRes] = await Promise.all([net.getAdminOverview(), net.getAiDesignJobs()]);
      if (!silent) setLoading(false);
      if (res.error) {
        setFeedback({ kind: 'err', text: res.error });
      } else if (res.data) {
        setOverview(res.data);
        setTargetUserId((prev) => {
          if (prev && res.data!.users.some((u) => u.id === prev)) return prev;
          return res.data!.users[0]?.id || '';
        });
      }
      if (jobsRes.jobs) {
        applyAiJobsSnapshot(jobsRes.jobs);
      }
    },
    [applyAiJobsSnapshot]
  );

  const hasActiveAiJob = useMemo(
    () => aiJobs.some((j) => j.status === 'queued' || j.status === 'running'),
    [aiJobs]
  );

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    void refresh(false);
  }, [open, refresh]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(
      () => {
        void refresh(true);
      },
      hasActiveAiJob ? 1400 : 5000
    );
    return () => window.clearInterval(timer);
  }, [open, refresh, hasActiveAiJob]);

  useEffect(() => {
    if (!open) return;
    return net.onAdminEvent((ev) => {
      if (ev.type !== 'admin_ai_job') return;
      const job = ev.job;
      setAiJobs((prev) => {
        const idx = prev.findIndex((j) => j.jobId === job.jobId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = job;
          return next;
        }
        return [job, ...prev].slice(0, 40);
      });
      if (selectedJobIdRef.current === job.jobId || !selectedJobIdRef.current) {
        setSelectedJobId(job.jobId);
        const jGuns = getJobGuns(job);
        if (job.status === 'completed' && jGuns.length > 0) {
          rotRef.current.yaw = 0.55;
          rotRef.current.pitch = 0.22;
          const keepIdx = Math.min(selectedVariantIdxRef.current, jGuns.length - 1);
          setSelectedVariantIdx(keepIdx);
          setDraftGun(jGuns[keepIdx] || jGuns[0]);
          setDesignAttempt(job.attempt || 1);
          const countMsg = jGuns.length > 1 ? ` ${jGuns.length}개의 서로 다른 시안` : ` "${jGuns[0].n}" 3D 모델`;
          setFeedback({
            kind: 'ok',
            text: job.granted
              ? `🎁${countMsg} 완성 및 ${job.targetNick || job.targetUserId}에게 자동 지급 처리했어요!`
              : job.attempt > 1
              ? `🔄 ${job.attempt}회차${countMsg}을(를) 완성했어요! 위 탭에서 시안을 비교해 보세요.`
              : `🤖 AI가${countMsg}을(를) 완성했어요! 마음에 드는 시안을 선택해 지급하세요.`,
          });
          if (job.granted) {
            void refresh(true);
            onSelfSynced?.();
          }
        } else if (job.status === 'failed') {
          setDraftGun(null);
          setFeedback({ kind: 'err', text: job.error || 'AI 총기 설계에 실패했어요. 다시 시도해 주세요.' });
        } else {
          setDraftGun(null);
        }
      }
    });
  }, [open, refresh, onSelfSynced]);

  // Manage standalone 3D WebGL preview loop whenever AI designer has a draftGun
  useEffect(() => {
    if (!open || tab !== 'ai-gun' || !draftGun) {
      if (previewerRef.current) {
        previewerRef.current.dispose();
        previewerRef.current = null;
      }
      return;
    }
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!previewerRef.current) {
      previewerRef.current = createStandaloneGunPreviewer();
    }
    const previewGun = customGunToGunDef(draftGun, 999);
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      if (autoSpin && !rotRef.current.dragging) {
        rotRef.current.yaw += dt * 0.72;
      }
      if (previewCanvasRef.current && previewerRef.current) {
        previewerRef.current.render(previewCanvasRef.current, previewGun, rotRef.current.yaw, rotRef.current.pitch, undefined, now / 1000);
      }
      rafId = window.requestAnimationFrame(frame);
    };
    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [open, tab, draftGun, autoSpin]);

  useEffect(() => {
    return () => {
      if (previewerRef.current) {
        previewerRef.current.dispose();
        previewerRef.current = null;
      }
    };
  }, []);

  const filteredUsers = useMemo(() => {
    if (!overview) return [];
    const q = search.trim().toLowerCase();
    return overview.users.filter((u) => {
      if (tab === 'online' && !u.online) return false;
      if (tab === 'banned' && !u.banned) return false;
      if (q && !u.id.toLowerCase().includes(q) && !u.nick.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [overview, tab, search]);

  if (!open) return null;

  const runAction = async (key: string, fn: () => Promise<{ error?: string }>, successText: string) => {
    setBusyKey(key);
    setFeedback(null);
    const res = await fn();
    setBusyKey(null);
    if (res.error) {
      setFeedback({ kind: 'err', text: res.error });
    } else {
      setFeedback({ kind: 'ok', text: successText });
      await refresh(true);
      onSelfSynced?.();
    }
  };

  const handleAnnounce = async () => {
    const msg = announceText.trim();
    if (!msg) return;
    setBusyKey('announce');
    setFeedback(null);
    const res = await net.sendAdminAnnounce(msg);
    setBusyKey(null);
    if (res.error) {
      setFeedback({ kind: 'err', text: res.error });
    } else {
      setAnnounceText('');
      setFeedback({ kind: 'ok', text: `접속자 ${res.sent ?? 0}명에게 실시간 공지를 전송했어요.` });
    }
  };

  const handleAiDesign = async (
    nextAttempt: number,
    overridePrompt?: {
      gunName: string;
      details: string;
      projectileDetails?: string;
      projShape?: ProjectileShape;
      projGrenadeId?: string;
      projTraits?: ProjectileTrait[];
      projTraitDetails?: string;
    }
  ) => {
    const nameTrim = (overridePrompt ? overridePrompt.gunName : gunName).trim();
    const detailsTrim = (overridePrompt ? overridePrompt.details : gunDetails).trim();
    const projDetailsTrim = (overridePrompt ? overridePrompt.projectileDetails || '' : projDetails).trim();
    const nextProjShape = overridePrompt ? overridePrompt.projShape || 'auto' : projShape;
    const nextProjGrenadeId = (
      overridePrompt ? overridePrompt.projGrenadeId || '' : projGrenadeId
    ).trim();
    const nextProjTraits = overridePrompt ? overridePrompt.projTraits || [] : projTraits;
    const projTraitDetailsTrim = (overridePrompt ? overridePrompt.projTraitDetails || '' : projTraitDetails).trim();
    if (nextProjShape === 'grenade' && !nextProjGrenadeId) {
      setFeedback({
        kind: 'err',
        text: '💣 어떤 수류탄을 발사할지 선택해 주세요! 아래 상점 수류탄 7종 중 하나를 고르면 총기용으로 훨씬 약화된 피해로 제작됩니다.',
      });
      return;
    }
    if (
      !nameTrim &&
      !detailsTrim &&
      !projDetailsTrim &&
      !projTraitDetailsTrim &&
      nextProjTraits.length === 0 &&
      !(nextProjShape === 'grenade' && nextProjGrenadeId)
    ) {
      setFeedback({ kind: 'err', text: '원하는 총기 이름, 세부 특징 또는 발사체 모양·특성을 먼저 입력해 주세요.' });
      return;
    }
    setBusyKey('ai-queue');
    setFeedback(null);
    setDraftGun(null);
    setSelectedVariantIdx(0);
    setDesignAttempt(nextAttempt);
    const res = await net.startAiDesignJob({
      targetUserId: targetUserId || undefined,
      gunName: nameTrim,
      details: detailsTrim || nameTrim || projDetailsTrim || projTraitDetailsTrim || (nextProjGrenadeId ? `${getGrenadeById(nextProjGrenadeId).n} 발사 총기` : ''),
      projectileDetails: projDetailsTrim || undefined,
      projShape: nextProjShape !== 'auto' ? nextProjShape : undefined,
      projGrenadeId: nextProjShape === 'grenade' && nextProjGrenadeId ? nextProjGrenadeId : undefined,
      projTraits: nextProjTraits.length > 0 ? nextProjTraits : undefined,
      projTraitDetails: projTraitDetailsTrim || undefined,
      count: designCount,
      attempt: nextAttempt,
      autoGrant: autoGrantOnComplete && Boolean(targetUserId),
      autoEquip: autoEquipGrant,
    });
    setBusyKey(null);
    if (res.error || !res.job) {
      setFeedback({ kind: 'err', text: res.error || 'AI 총기 설계 요청에 실패했어요.' });
      return;
    }
    const job = res.job;
    selectedJobIdRef.current = job.jobId;
    setSelectedJobId(job.jobId);
    setAiJobs((prev) => [job, ...prev.filter((j) => j.jobId !== job.jobId)].slice(0, 40));
    const jobGuns = getJobGuns(job);
    if (job.status === 'completed' && jobGuns.length > 0) {
      rotRef.current.yaw = 0.55;
      rotRef.current.pitch = 0.22;
      setSelectedVariantIdx(0);
      setDraftGun(jobGuns[0]);
      setDesignAttempt(job.attempt || nextAttempt);
      setFeedback({
        kind: 'ok',
        text: job.granted
          ? `🎁 ${jobGuns.length > 1 ? `${jobGuns.length}개 시안 중 "${jobGuns[0].n}"을(를)` : `"${jobGuns[0].n}"을(를)`} ${job.targetNick || job.targetUserId}에게 자동 지급했어요!`
          : jobGuns.length > 1
          ? `🤖 AI가 ${jobGuns.length}개의 서로 다른 총기 시안을 완성했어요! 비교 후 원하는 시안을 지급하세요.`
          : `🤖 "${jobGuns[0].n}" 모델을 완성했어요! 마음에 들면 플레이어에게 지급하세요.`,
      });
      if (job.granted) {
        void refresh(true);
        onSelfSynced?.();
      }
      return;
    }
    if (job.status === 'failed') {
      setDraftGun(null);
      setFeedback({ kind: 'err', text: job.error || 'AI 총기 설계에 실패했어요.' });
      return;
    }
    setFeedback({
      kind: 'ok',
      text: job.autoGrant
        ? `⏳ AI가 백그라운드에서 시안 ${job.count || designCount}개를 설계 중입니다. 완성 즉시 첫 시안을 자동 지급합니다!`
        : `⏳ AI가 백그라운드에서 시안 ${job.count || designCount}개를 설계 중입니다. 창을 닫아도 서버에 안전하게 저장됩니다!`,
    });
  };

  const handleSelectAiJob = (job: AiDesignJob) => {
    selectedJobIdRef.current = job.jobId;
    setSelectedJobId(job.jobId);
    setSelectedVariantIdx(0);
    setDesignAttempt(job.attempt || 1);
    setGunName(job.gunName || '');
    setGunDetails(job.details || '');
    setProjShape((job.projShape as ProjectileShape) || 'auto');
    setProjGrenadeId(job.projGrenadeId || '');
    setProjDetails(job.projectileDetails || '');
    setProjTraits(job.projTraits || []);
    setProjTraitDetails(job.projTraitDetails || '');
    if (job.count) setDesignCount(Math.max(1, Math.min(5, job.count)));
    if (job.targetUserId && overview?.users.some((u) => u.id === job.targetUserId)) {
      setTargetUserId(job.targetUserId);
    }
    const jGuns = getJobGuns(job);
    if (job.status === 'completed' && jGuns.length > 0) {
      rotRef.current.yaw = 0.55;
      rotRef.current.pitch = 0.22;
      setDraftGun(jGuns[0]);
    } else {
      setDraftGun(null);
    }
    if (job.status === 'failed' && job.error) {
      setFeedback({ kind: 'err', text: job.error });
    }
  };

  const handleDeleteAiJob = async (jobId: string) => {
    setBusyKey(`ai-del-${jobId}`);
    const res = await net.deleteAiDesignJob(jobId);
    setBusyKey(null);
    if (res.error) {
      setFeedback({ kind: 'err', text: res.error });
      return;
    }
    if (res.jobs) {
      setAiJobs(res.jobs);
      if (selectedJobId === jobId) {
        const nextJob = res.jobs.find((j) => getJobGuns(j).length > 0) || res.jobs[0] || null;
        selectedJobIdRef.current = nextJob?.jobId || null;
        setSelectedJobId(nextJob?.jobId || null);
        setSelectedVariantIdx(0);
        const nextGuns = getJobGuns(nextJob);
        setDraftGun(nextJob?.status === 'completed' && nextGuns[0] ? nextGuns[0] : null);
      }
    }
  };

  const handleGrantDraftGun = async (grantAll = false) => {
    if (!draftGun || !targetUserId) {
      setFeedback({ kind: 'err', text: '지급할 대상 플레이어와 생성된 총기가 필요해요.' });
      return;
    }
    const targetAcc = overview?.users.find((u) => u.id === targetUserId);
    const targetLabel = targetAcc ? `${targetAcc.nick || targetAcc.id} (@${targetAcc.id})` : targetUserId;
    setBusyKey(grantAll ? 'ai-grant-all' : 'ai-grant');
    setFeedback(null);
    const promptText = `${gunName.trim() ? `[${gunName.trim()}] ` : ''}${gunDetails.trim()}`.slice(0, 240);
    const matchedSelected = selectedJobId ? aiJobs.find((j) => j.jobId === selectedJobId) : null;
    const matchedGuns = getJobGuns(matchedSelected);
    const origGun = matchedGuns.find((g) => g.cid === draftGun.cid);
    const isLocallyModified =
      !grantAll &&
      (!matchedSelected ||
        !origGun ||
        Boolean(origGun.dual) !== Boolean(draftGun.dual) ||
        Boolean(origGun.alternateFire) !== Boolean(draftGun.alternateFire));
    const res =
      matchedSelected && matchedSelected.status === 'completed' && !isLocallyModified
        ? await net.grantAiDesignJob(matchedSelected.jobId, {
            targetUserId,
            prompt: promptText || undefined,
            autoEquip: autoEquipGrant,
            gunCid: grantAll ? undefined : draftGun.cid,
            grantAll,
          })
        : await net.adminGrantCustomGun(targetUserId, {
            gun: draftGun,
            prompt: promptText,
            autoEquip: autoEquipGrant,
            jobId: selectedJobId || undefined,
          });
    setBusyKey(null);
    const grantedGunsList = 'guns' in res && Array.isArray(res.guns) ? res.guns : undefined;
    if (res.error || (!res.gun && !(grantedGunsList && grantedGunsList.length > 0))) {
      setFeedback({ kind: 'err', text: res.error || '전용 총기 지급에 실패했어요.' });
      return;
    }
    const countGranted = grantedGunsList?.length || 1;
    setFeedback({
      kind: 'ok',
      text: grantAll
        ? `🎁 시안 ${countGranted}정을 ${targetLabel} 플레이어에게 모두 지급했어요!`
        : `🎁 "${res.gun!.n}"을(를) ${targetLabel} 플레이어에게만 단독 지급했어요!`,
    });
    await refresh(true);
    onSelfSynced?.();
  };

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const renderUserCard = (u: AdminUserSummary) => {
    const isSelf = overview?.adminId === u.id;
    const coinDraft = coinInputs[u.id] ?? '';
    const banDraft = banReasons[u.id] ?? '';
    const userCustomGuns = u.customGuns || [];
    const { rank } = getRankForXp(u.accountXp || 0);
    return (
      <div
        key={u.id}
        className={[
          'rounded-xl border p-3 text-left transition-colors',
          u.banned
            ? 'border-[#ff5a5f]/50 bg-[#2a141c]/85'
            : u.online
            ? 'border-[#4cd964]/45 bg-[#152427]/85'
            : 'border-[#3a4270] bg-[#161b30]/85',
        ].join(' ')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={[
                'inline-block h-2.5 w-2.5 shrink-0 rounded-full',
                u.banned ? 'bg-[#ff5a5f]' : u.online ? 'bg-[#4cd964]' : 'bg-white/30',
              ].join(' ')}
            />
            <img
              src={getRankIconUrl(rank.idx)}
              alt={rank.name}
              className="h-5 w-5 shrink-0 object-contain"
            />
            <span
              className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-extrabold"
              style={{ color: rank.color, backgroundColor: 'rgba(255,255,255,0.07)' }}
            >
              [{rank.name}]
            </span>
            <span className="truncate text-sm font-bold text-white">{u.nick || u.id}</span>
            <span className="text-xs text-white/60">@{u.id}</span>
            {u.role === 'admin' && (
              <span className="rounded-md bg-[#ffd166]/20 px-1.5 py-0.5 text-[11px] font-bold text-[#ffd166]">
                👑 관리자
              </span>
            )}
            {isSelf && (
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-white/80">
                나
              </span>
            )}
            {u.banned && (
              <span className="rounded-md bg-[#ff5a5f]/25 px-1.5 py-0.5 text-[11px] font-bold text-[#ff9aa2]">
                🚫 차단됨
              </span>
            )}
          </div>
          <div className="text-xs text-white/65">
            {u.online
              ? u.rooms.length > 0
                ? `🎮 방 ${u.rooms.map((r) => (r.startsWith('p-') ? `⚔️${r.slice(2)}` : r.replace(/^g-/, ''))).join(', ')}`
                : '🟢 로비 접속중'
              : `최근 ${formatTime(u.ts)}`}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-3 text-xs text-white/80">
          <span>💰 {u.coins.toLocaleString()} 코인</span>
          <span>🏅 {rank.name} ({(u.accountXp || 0).toLocaleString()} XP)</span>
          <span>🏆 최고 {u.best}킬 · Lv.{u.bestLv}</span>
          <span>🗺️ 맵 {u.maxStg}/15</span>
          <span>🔫 도감 {u.seenCount}/120</span>
          {userCustomGuns.length > 0 && (
            <span className="font-semibold text-[#c084fc]">🎁 전용 AI 총 {userCustomGuns.length}정</span>
          )}
        </div>
        {userCustomGuns.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {userCustomGuns.map((cg) => (
              <span
                key={cg.cid}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#a855f7]/45 bg-[#24163d]/80 px-2 py-0.5 text-[11px] text-[#e9d5ff]"
              >
                <span className="inline-block h-2 w-2 rounded-sm" style={{ backgroundColor: cg.c }} />
                <span className="font-bold">{cg.n}</span>
                <span className="text-white/55">({cg.ty})</span>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  title="전용 총기 회수"
                  onClick={() =>
                    void runAction(
                      `delcg-${u.id}-${cg.cid}`,
                      () => net.adminDeleteCustomGun(u.id, cg.cid),
                      `${u.id}의 전용 총기 "${cg.n}"을(를) 회수했어요.`
                    )
                  }
                  className="ml-0.5 rounded px-1 text-[#fca5a5] hover:bg-[#ff5a5f]/25 disabled:opacity-40"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
        {u.banned && u.banReason && (
          <div className="mt-1.5 text-xs text-[#ff9aa2]">차단 사유: {u.banReason}</div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => {
              setTargetUserId(u.id);
              setTab('ai-gun');
              setFeedback(null);
            }}
            className="rounded-lg border border-[#c084fc]/60 bg-[#a855f7]/20 px-2.5 py-1 text-xs font-bold text-[#e9d5ff] hover:bg-[#a855f7]/35 disabled:opacity-40"
          >
            🤖 AI 총기 선물
          </button>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                `coin-${u.id}`,
                () => net.adminSetCoins(u.id, { delta: 1000 }),
                `${u.id}에게 1,000 코인을 지급했어요.`
              )
            }
            className="rounded-lg border border-[#ffd166]/50 bg-[#ffd166]/15 px-2.5 py-1 text-xs font-bold text-[#ffd166] hover:bg-[#ffd166]/25 disabled:opacity-40"
          >
            +1,000 코인
          </button>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                `coin5k-${u.id}`,
                () => net.adminSetCoins(u.id, { delta: 5000 }),
                `${u.id}에게 5,000 코인을 지급했어요.`
              )
            }
            className="rounded-lg border border-[#ffd166]/50 bg-[#ffd166]/15 px-2.5 py-1 text-xs font-bold text-[#ffd166] hover:bg-[#ffd166]/25 disabled:opacity-40"
          >
            +5,000 코인
          </button>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              max={99999999}
              placeholder="직접 설정"
              value={coinDraft}
              onChange={(e) => setCoinInputs((prev) => ({ ...prev, [u.id]: e.target.value }))}
              className="w-24 rounded-lg border border-[#3a4270] bg-[#0f1220] px-2 py-1 text-xs text-white outline-none focus:border-[#ffd166]"
            />
            <button
              type="button"
              disabled={busyKey !== null || coinDraft.trim() === ''}
              onClick={() => {
                const val = Number(coinDraft);
                if (!Number.isFinite(val)) return;
                void runAction(
                  `coinset-${u.id}`,
                  () => net.adminSetCoins(u.id, { set: val }),
                  `${u.id} 코인을 ${Math.max(0, Math.floor(val)).toLocaleString()}으로 설정했어요.`
                );
              }}
              className="rounded-lg border border-[#3a4270] bg-[#1d2238] px-2 py-1 text-xs font-bold text-white hover:border-[#ffd166] disabled:opacity-40"
            >
              적용
            </button>
          </div>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                `unlock-${u.id}`,
                () => net.adminUnlockAll(u.id),
                `${u.id}의 모든 스킨·오라·근접무기·도감을 해금했어요.`
              )
            }
            className="rounded-lg border border-[#38bdf8]/50 bg-[#38bdf8]/15 px-2.5 py-1 text-xs font-bold text-[#7dd3fc] hover:bg-[#38bdf8]/25 disabled:opacity-40"
          >
            🎁 전체 해금
          </button>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() =>
              void runAction(
                `lock-${u.id}`,
                () => net.adminLockAll(u.id),
                `${u.id}의 전체 해금을 취소(초기화)했어요.`
              )
            }
            className="rounded-lg border border-[#fb923c]/55 bg-[#fb923c]/15 px-2.5 py-1 text-xs font-bold text-[#fdba74] hover:bg-[#fb923c]/25 disabled:opacity-40"
          >
            🔒 해금 취소
          </button>
        </div>

        {!isSelf && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
            {u.online && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    `kick-${u.id}`,
                    () => net.adminKickUser(u.id, '관리자에 의해 접속이 종료되었어요.'),
                    `${u.id} 접속을 강제 종료했어요.`
                  )
                }
                className="rounded-lg border border-[#f59e0b]/60 bg-[#f59e0b]/15 px-2.5 py-1 text-xs font-bold text-[#fcd34d] hover:bg-[#f59e0b]/25 disabled:opacity-40"
              >
                ⚡ 강제 퇴장
              </button>
            )}
            {!u.banned ? (
              <div className="flex flex-wrap items-center gap-1">
                <input
                  type="text"
                  maxLength={60}
                  placeholder="차단 사유 (선택)"
                  value={banDraft}
                  onChange={(e) => setBanReasons((prev) => ({ ...prev, [u.id]: e.target.value }))}
                  className="w-32 rounded-lg border border-[#3a4270] bg-[#0f1220] px-2 py-1 text-xs text-white outline-none focus:border-[#ff5a5f]"
                />
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() =>
                    void runAction(
                      `ban-${u.id}`,
                      () => net.adminBanUser(u.id, true, banDraft),
                      `${u.id} 계정을 차단했어요.`
                    )
                  }
                  className="rounded-lg border border-[#ff5a5f]/60 bg-[#ff5a5f]/15 px-2.5 py-1 text-xs font-bold text-[#ff9aa2] hover:bg-[#ff5a5f]/25 disabled:opacity-40"
                >
                  🚫 차단
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    `unban-${u.id}`,
                    () => net.adminBanUser(u.id, false),
                    `${u.id} 차단을 해제했어요.`
                  )
                }
                className="rounded-lg border border-[#4cd964]/60 bg-[#4cd964]/15 px-2.5 py-1 text-xs font-bold text-[#86efac] hover:bg-[#4cd964]/25 disabled:opacity-40"
              >
                🔓 차단 해제
              </button>
            )}
            {u.role === 'admin' && u.id !== 'applepie_com' ? (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void runAction(
                    `role-${u.id}`,
                    () => net.adminSetRole(u.id, 'user'),
                    `${u.id}의 관리자 권한을 해제했어요.`
                  )
                }
                className="rounded-lg border border-[#a78bfa]/60 bg-[#a78bfa]/15 px-2.5 py-1 text-xs font-bold text-[#ddd6fe] hover:bg-[#a78bfa]/25 disabled:opacity-40"
              >
                권한 해제
              </button>
            ) : (
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-white/50">
                일반 계정 전용 (applepie_com만 관리자)
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderAiGunDesigner = () => {
    const selectedUser = overview?.users.find((u) => u.id === targetUserId) || null;
    const isBusy = busyKey !== null;
    const magSpec = draftGun ? getGunMagSpec(customGunToGunDef(draftGun, 999)) : null;
    const selectedJob = selectedJobId ? aiJobs.find((j) => j.jobId === selectedJobId) || null : null;
    const activeJobsCount = aiJobs.filter((j) => j.status === 'queued' || j.status === 'running').length;

    return (
      <div className="space-y-3 text-left">
        <div className="rounded-xl border border-[#7c3aed]/50 bg-[#181632]/90 p-3.5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-extrabold text-[#e9d5ff]">🤖 AI 전용 총기 제작실</h3>
              <p className="m-0 text-xs text-white/65">
                요청을 보내면 서버 백그라운드에서 계속 설계하며, 관리자 패널을 닫거나 게임을 나가도 결과가 저장·지급됩니다.
              </p>
            </div>
            {activeJobsCount > 0 && (
              <span className="rounded-lg border border-[#c084fc]/60 bg-[#9333ea]/30 px-2.5 py-1 text-[11px] font-bold text-[#e9d5ff]">
                ⏳ 백그라운드 설계 {activeJobsCount}건 진행중
              </span>
            )}
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">1. 받을 실제 플레이어 선택</label>
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                disabled={isBusy}
                className="w-full rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs font-semibold text-white outline-none focus:border-[#c084fc]"
              >
                {!overview || overview.users.length === 0 ? (
                  <option value="">가입된 플레이어가 없어요</option>
                ) : (
                  overview.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      [{getRankForXp(u.accountXp || 0).rank.name}] {u.nick || u.id} (@{u.id}) · {u.online ? '🟢접속중' : '오프라인'}
                      {u.role === 'admin' ? ' [관리자]' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">2. 원하는 총기 이름 / 콘셉트</label>
              <input
                type="text"
                maxLength={60}
                value={gunName}
                onChange={(e) => setGunName(e.target.value)}
                disabled={isBusy}
                placeholder="예: 크라이오 팬텀 레일건 / 황금 드래곤 데글"
                className="w-full rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs text-white outline-none focus:border-[#c084fc]"
              />
            </div>
          </div>

          <div className="mt-2.5">
            <label className="mb-1 block text-xs font-bold text-white/80">3. 세부 특징 · 외형 · 성능 요구사항</label>
            <textarea
              rows={3}
              maxLength={600}
              value={gunDetails}
              onChange={(e) => setGunDetails(e.target.value)}
              disabled={isBusy}
              placeholder="예: 불펍 돌격소총 / 3점사 / 하얀 몸체에 하늘색 발광 에너지 코어 / 소음기, 대형 스코프, 양각대 장착 / 데미지 55, 600 RPM, 탄창 40발, 3명 관통, 둔화 40%"
              className="w-full resize-none rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs text-white outline-none focus:border-[#c084fc]"
            />
          </div>

          <div className="mt-2.5 grid gap-2.5 md:grid-cols-[200px_1fr]">
            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">4. 발사체 형태 (선택)</label>
              <select
                value={projShape}
                onChange={(e) => {
                  const val = e.target.value as ProjectileShape;
                  setProjShape(val);
                  if (val !== 'grenade') setProjGrenadeId('');
                }}
                disabled={isBusy}
                className="w-full rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs text-white outline-none focus:border-[#c084fc]"
              >
                {PROJ_SHAPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-white/80">발사체 세부 모양 / 색상 / 효과 (선택)</label>
              <input
                type="text"
                maxLength={240}
                value={projDetails}
                onChange={(e) => setProjDetails(e.target.value)}
                disabled={isBusy}
                placeholder="예: 빠르게 회전하는 초대형 황금 수리검, 불꽃 궤적 / 하트 모양 분홍 레이저 / 얼음 고드름"
                className="w-full rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs text-white outline-none focus:border-[#c084fc]"
              />
            </div>
          </div>

          {projShape === 'grenade' && (
            <div className="mt-2.5 rounded-lg border border-[#fb923c]/60 bg-[#231510]/85 p-2.5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-extrabold text-[#fdba74]">
                  💣 어떤 상점 수류탄을 발사할까요? (필수 선택)
                </label>
                <span className="text-[11px] text-white/65">
                  총기 발사용이라 상점 수류탄보다 데미지가 훨씬 약하게 적용됩니다.
                </span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {GRENADE_WEAPONS.map((gr) => {
                  const lg = getLauncherGrenadeSpec(gr.id);
                  const active = projGrenadeId === gr.id;
                  const fxLabel =
                    gr.id === 'cryo_rgn'
                      ? '빙결 슬로우'
                      : gr.fx === 'redwave'
                      ? '적색 충격파'
                      : gr.fx === 'shockwave'
                      ? '청색 충격파'
                      : '파편 폭발';
                  return (
                    <button
                      key={gr.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setProjGrenadeId(gr.id)}
                      className={[
                        'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors disabled:opacity-45',
                        active
                          ? 'border-[#fb923c] bg-[#f97316]/25 text-white'
                          : 'border-[#3a4270] bg-[#14172a] text-white/85 hover:border-[#fdba74]',
                      ].join(' ')}
                    >
                      <div className="flex w-full items-center gap-1.5">
                        <span
                          className="inline-block h-3 w-3 shrink-0 rounded-full border"
                          style={{ backgroundColor: gr.bodyColor, borderColor: gr.bandColor }}
                        />
                        <span className="truncate text-xs font-extrabold">{active ? '✓ ' : ''}{gr.n}</span>
                        <span className="ml-auto shrink-0 rounded bg-white/10 px-1 py-0.5 text-[10px] font-bold text-[#fde68a]">
                          {fxLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-white/70">
                        약화 피해 <strong className="text-[#fdba74]">~{lg.dmg}</strong>{' '}
                        <span className="text-white/45">(상점 {gr.dmg.toLocaleString()})</span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {!projGrenadeId && (
                <div className="mt-1.5 text-[11px] font-semibold text-[#fca5a5]">
                  ⚠️ 발사할 수류탄 종류를 먼저 선택해야 AI 제작을 시작할 수 있어요.
                </div>
              )}
            </div>
          )}

          <div className="mt-2.5 rounded-lg border border-white/10 bg-[#0f1220]/70 p-2.5">
            <label className="mb-1.5 block text-xs font-bold text-white/80">5. 발사체 특성 (복수 선택 · 설명 입력 가능)</label>
            <div className="flex flex-wrap gap-1.5">
              {PROJ_TRAIT_OPTIONS.map((opt) => {
                const active = projTraits.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      setProjTraits((prev) =>
                        prev.includes(opt.value) ? prev.filter((t) => t !== opt.value) : [...prev, opt.value]
                      )
                    }
                    className={[
                      'rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-45',
                      active
                        ? 'border-[#38bdf8] bg-[#0ea5e9]/25 text-[#e0f2fe]'
                        : 'border-[#3a4270] bg-[#161b30] text-white/75 hover:border-[#60a5fa]',
                    ].join(' ')}
                  >
                    {active ? '✓ ' : ''}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              maxLength={240}
              value={projTraitDetails}
              onChange={(e) => setProjTraitDetails(e.target.value)}
              disabled={isBusy}
              placeholder="발사체 특성 설명 (선택) — 예: 벽에 3번 도탄되고 맞으면 4갈래로 분열 + 화상 / 부메랑처럼 돌아오며 흡혈"
              className="mt-2 w-full rounded-lg border border-[#3a4270] bg-[#0f1220] px-2.5 py-2 text-xs text-white outline-none focus:border-[#38bdf8]"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-white/85">
                <input
                  type="checkbox"
                  checked={autoGrantOnComplete}
                  onChange={(e) => setAutoGrantOnComplete(e.target.checked)}
                  className="accent-[#c084fc]"
                />
                설계 완료 즉시 첫 번째 시안을 자동 지급 (나가도 자동 지급)
              </label>
              <div className="text-[11px] text-white/55">
                {selectedUser
                  ? `현재 대상: ${selectedUser.nick || selectedUser.id} (@${selectedUser.id})`
                  : '플레이어를 선택해 주세요.'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-[#3a4270] bg-[#0f1220] p-1">
                <span className="px-1.5 text-[11px] font-bold text-white/70">시안</span>
                {[1, 2, 3, 4, 5].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDesignCount(cnt)}
                    className={[
                      'rounded-lg px-2 py-1 text-[11px] font-extrabold transition-colors disabled:opacity-45',
                      designCount === cnt
                        ? 'bg-[#c084fc] text-[#170924]'
                        : 'text-white/75 hover:bg-white/10',
                    ].join(' ')}
                  >
                    {cnt}개
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={
                  isBusy ||
                  (projShape !== 'grenade' &&
                    !gunName.trim() &&
                    !gunDetails.trim() &&
                    !projDetails.trim() &&
                    !projTraitDetails.trim() &&
                    projTraits.length === 0)
                }
                onClick={() => void handleAiDesign(1)}
                className="rounded-xl border border-[#c084fc] bg-[#9333ea] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#a855f7] disabled:opacity-45"
              >
                {busyKey === 'ai-queue' ? '⏳ 서버 작업 등록 중...' : `✨ AI 총기 ${designCount}개 설계`}
              </button>
            </div>
          </div>
        </div>

        {selectedJob && (selectedJob.status === 'queued' || selectedJob.status === 'running') && (
          <div className="rounded-xl border border-[#c084fc]/55 bg-[#20193d]/90 px-3.5 py-2.5 text-xs text-[#e9d5ff]">
            <div className="font-extrabold">
              {selectedJob.status === 'running'
                ? `🤖 서버 백그라운드에서 AI가 서로 다른 3D 모델 ${selectedJob.count || 3}개를 조립하고 있어요...`
                : '📋 백그라운드 작업 대기열에서 순서를 기다리고 있어요...'}
            </div>
            <div className="mt-0.5 text-[11px] text-white/75">
              관리자 창을 닫거나 로그아웃·종료하셔도 AI가 끝까지 완성해서 저장{selectedJob.autoGrant ? ' 후 자동 지급' : ''}합니다.
            </div>
          </div>
        )}

        {selectedJob && selectedJob.status === 'failed' && (
          <div className="rounded-xl border border-[#ff5a5f]/60 bg-[#2d1219]/90 px-3.5 py-2.5 text-xs text-[#fecaca]">
            <div className="font-extrabold">❌ AI 총기 설계에 실패했어요</div>
            <div className="mt-0.5 text-[11px] text-[#fca5a5]/90">
              {selectedJob.error || '알 수 없는 오류가 발생했어요. 요청 내용을 다듬어 다시 시도해 주세요.'}
            </div>
          </div>
        )}

        {draftGun && (() => {
          const activeVariants = getJobGuns(selectedJob);
          const grantedCidSet = new Set<string>(selectedJob?.grantedCids || []);
          const ungrantedCount = activeVariants.filter((g) => !grantedCidSet.has(g.cid)).length;
          return (
          <div key={draftGun.cid} className="rounded-xl border border-[#3a4270] bg-[#14192d]/95 p-3.5">
            {activeVariants.length > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-1.5 border-b border-white/10 pb-2.5">
                <span className="mr-1 text-[11px] font-extrabold text-[#e9d5ff]">
                  🎨 생성된 시안 ({activeVariants.length}개)
                </span>
                {activeVariants.map((vg, idx) => {
                  const isActive = draftGun.cid === vg.cid;
                  const isGranted = grantedCidSet.has(vg.cid);
                  return (
                    <button
                      key={vg.cid}
                      type="button"
                      onClick={() => {
                        setSelectedVariantIdx(idx);
                        rotRef.current.yaw = 0.55;
                        rotRef.current.pitch = 0.22;
                        setDraftGun(vg);
                      }}
                      className={[
                        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition-colors',
                        isActive
                          ? 'border-[#c084fc] bg-[#9333ea]/35 text-white'
                          : 'border-[#3a4270] bg-[#0f1220] text-white/80 hover:border-[#c084fc]/70',
                      ].join(' ')}
                    >
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border border-white/40"
                        style={{ backgroundColor: vg.c }}
                      />
                      <span>#{idx + 1}</span>
                      <span className="max-w-[140px] truncate">{vg.n}</span>
                      <span className="text-[10px] text-white/55">{vg.a.length}파츠</span>
                      {isGranted && (
                        <span className="rounded bg-[#4cd964]/20 px-1 py-0.5 text-[9px] font-extrabold text-[#86efac]">
                          지급됨
                        </span>
                      )}
                    </button>
                  );
                })}
                {ungrantedCount > 1 && (
                  <button
                    type="button"
                    disabled={isBusy || !targetUserId}
                    onClick={() => void handleGrantDraftGun(true)}
                    className="ml-auto rounded-lg border border-[#4cd964]/60 bg-[#22c55e]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#86efac] hover:bg-[#22c55e]/35 disabled:opacity-45"
                  >
                    {busyKey === 'ai-grant-all' ? '지급 중...' : `🎁 남은 ${ungrantedCount}개 모두 지급`}
                  </button>
                )}
              </div>
            )}
            <div className="grid gap-3 md:grid-cols-[300px_1fr]">
              <div className="flex flex-col">
                <div className="relative overflow-hidden rounded-xl border border-[#3a4270] bg-[#0b0e19]">
                  <canvas
                    ref={previewCanvasRef}
                    width={300}
                    height={210}
                    onPointerDown={(e) => {
                      rotRef.current.dragging = true;
                      rotRef.current.lastX = e.clientX;
                      rotRef.current.lastY = e.clientY;
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!rotRef.current.dragging) return;
                      const dx = e.clientX - rotRef.current.lastX;
                      const dy = e.clientY - rotRef.current.lastY;
                      rotRef.current.lastX = e.clientX;
                      rotRef.current.lastY = e.clientY;
                      rotRef.current.yaw -= dx * 0.014;
                      rotRef.current.pitch = Math.max(-1.05, Math.min(1.15, rotRef.current.pitch + dy * 0.012));
                    }}
                    onPointerUp={(e) => {
                      rotRef.current.dragging = false;
                      try {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                    onPointerCancel={() => {
                      rotRef.current.dragging = false;
                    }}
                    className="block h-[210px] w-full cursor-grab touch-none active:cursor-grabbing"
                  />
                  <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-bold text-[#ffd166]">
                    3D 미리보기 · 시안 #{designAttempt}
                  </div>
                  <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white/75">
                    드래그해서 360° 회전
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoSpin((prev) => !prev)}
                    className="absolute bottom-2 right-2 rounded border border-white/20 bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white hover:border-[#ffd166]"
                  >
                    {autoSpin ? '⏸ 정지' : '▶ 회전'}
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded border border-white/40"
                      style={{ backgroundColor: draftGun.c }}
                    />
                    <span className="text-base font-extrabold text-[#ffd166]">{draftGun.n}</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-bold text-white/90">
                      {draftGun.ty}
                    </span>
                    <span className="text-xs text-white/60">
                      {draftGun.cat} · {draftGun.cal}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/85">{draftGun.desc}</p>

                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">피해량</span>{' '}
                      <strong className="text-white">
                        {draftGun.d}
                        {draftGun.b > 1 ? `×${draftGun.b}` : ''}
                      </strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">발사속도</span>{' '}
                      <strong className="text-white">{draftGun.rpm} RPM</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">탄창</span>{' '}
                      <strong className="text-white">{magSpec?.mag ?? draftGun.mag ?? draftGun.tk}발</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">관통</span>{' '}
                      <strong className="text-white">
                        {draftGun.p}명 (관통력 {draftGun.pen})
                      </strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">치명 배율</span>{' '}
                      <strong className="text-white">×{draftGun.hs}</strong>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1">
                      <span className="text-white/55">부품/탄속</span>{' '}
                      <strong className="text-white">
                        {draftGun.a.length}파츠 · {draftGun.v}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    {draftGun.fireMode && (
                      <span className="rounded bg-[#a855f7]/20 px-1.5 py-0.5 font-bold text-[#e9d5ff]">
                        {draftGun.fireMode === 'semi' ? '🎯 단발' : draftGun.fireMode === 'burst' ? '💥 3점사' : '⚡ 연사'}
                      </span>
                    )}
                    {draftGun.homing && draftGun.homing > 0 ? (
                      <span className="rounded bg-[#38bdf8]/20 px-1.5 py-0.5 font-bold text-[#7dd3fc]">
                        유도({draftGun.homing})
                      </span>
                    ) : null}
                    {draftGun.hitSlow && draftGun.hitSlow > 0 ? (
                      <span className="rounded bg-[#60a5fa]/20 px-1.5 py-0.5 font-bold text-[#bfdbfe]">
                        둔화 {Math.round(draftGun.hitSlow * 100)}%
                      </span>
                    ) : null}
                    {draftGun.x > 0 ? (
                      <span className="rounded bg-[#fb923c]/20 px-1.5 py-0.5 font-bold text-[#fdba74]">
                        폭발 반경 {draftGun.x}
                      </span>
                    ) : null}
                    {draftGun.silenced && (
                      <span className="rounded bg-white/15 px-1.5 py-0.5 font-bold text-white/85">소음기</span>
                    )}
                    {draftGun.scoped && (
                      <span className="rounded bg-white/15 px-1.5 py-0.5 font-bold text-white/85">스코프</span>
                    )}
                    {draftGun.projShape && draftGun.projShape !== 'auto' && (
                      <span className="inline-flex items-center gap-1 rounded border border-[#38bdf8]/45 bg-[#0ea5e9]/15 px-1.5 py-0.5 font-bold text-[#bae6fd]">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full border border-white/50"
                          style={{ backgroundColor: draftGun.projColor || draftGun.c }}
                        />
                        발사체: {PROJ_SHAPE_LABELS[draftGun.projShape] || draftGun.projShape}
                        {draftGun.projDesc ? ` (${draftGun.projDesc})` : ''}
                        {draftGun.projScale && draftGun.projScale !== 1 ? ` · ×${draftGun.projScale}` : ''}
                        {draftGun.projSpin ? ` · 회전` : ''}
                        {draftGun.projTrail && draftGun.projTrail !== 'none' ? ` · 궤적:${draftGun.projTrail}` : ''}
                      </span>
                    )}
                    {draftGun.projGrenadeId && (() => {
                      const gr = getGrenadeById(draftGun.projGrenadeId);
                      const lg = getLauncherGrenadeSpec(draftGun.projGrenadeId);
                      return (
                        <span className="inline-flex items-center gap-1 rounded border border-[#fb923c]/55 bg-[#f97316]/20 px-1.5 py-0.5 font-bold text-[#fed7aa]">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border"
                            style={{ backgroundColor: gr.bodyColor, borderColor: gr.bandColor }}
                          />
                          상점 수류탄: {gr.n} (총기용 약화 ~{lg.dmg} / 상점 {gr.dmg.toLocaleString()})
                        </span>
                      );
                    })()}
                    {draftGun.projTraits && draftGun.projTraits.length > 0 && (
                      <>
                        {draftGun.projTraits.map((tr) => {
                          let extra = '';
                          if (tr === 'bounce' && draftGun.projBounces) extra = ` ${draftGun.projBounces}회`;
                          if (tr === 'split' && draftGun.projSplitCount) extra = ` ${draftGun.projSplitCount}갈래`;
                          if (tr === 'chain' && draftGun.projChainCount) extra = ` ${draftGun.projChainCount}연쇄`;
                          return (
                            <span
                              key={tr}
                              className="rounded border border-[#a855f7]/45 bg-[#9333ea]/20 px-1.5 py-0.5 font-bold text-[#e9d5ff]"
                            >
                              특성: {PROJ_TRAIT_LABELS[tr] || tr}
                              {extra}
                            </span>
                          );
                        })}
                        {draftGun.projTraitDesc && (
                          <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-white/80">
                            {draftGun.projTraitDesc}
                          </span>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const nextDual = !draftGun.dual;
                        setDraftGun({
                          ...draftGun,
                          dual: nextDual,
                          alternateFire: nextDual ? draftGun.alternateFire ?? false : false,
                        });
                      }}
                      className={`rounded px-2 py-0.5 text-xs font-bold transition-colors ${
                        draftGun.dual
                          ? 'border border-[#f472b6] bg-[#f472b6]/25 text-[#f9a8d4]'
                          : 'border border-white/20 bg-white/5 text-white/60 hover:bg-white/10'
                      }`}
                    >
                      {draftGun.dual ? '쌍수(듀얼) 적용됨' : '+ 쌍수(듀얼) 전환'}
                    </button>
                    {draftGun.dual && (
                      <div className="mt-1.5 flex w-full items-center gap-2">
                        <span className="text-xs font-bold text-white/75">발사방식:</span>
                        <button
                          type="button"
                          onClick={() => setDraftGun({ ...draftGun, alternateFire: false })}
                          className={`rounded-lg border px-2 py-0.5 text-xs font-bold transition-colors ${
                            !draftGun.alternateFire
                              ? 'border-[#ffd166] bg-[#ffd166] text-[#222]'
                              : 'border-[#3a4270] bg-[#1d2238] text-white'
                          }`}
                        >
                          같이 발사
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftGun({ ...draftGun, alternateFire: true })}
                          className={`rounded-lg border px-2 py-0.5 text-xs font-bold transition-colors ${
                            draftGun.alternateFire
                              ? 'border-[#ffd166] bg-[#ffd166] text-[#222]'
                              : 'border-[#3a4270] bg-[#1d2238] text-white'
                          }`}
                        >
                          번갈아 발사
                        </button>
                      </div>
                    )}
                    {draftGun.gatling && (
                      <span className="rounded bg-[#facc15]/20 px-1.5 py-0.5 font-bold text-[#fde047]">개틀링</span>
                    )}
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-white/80">
                    <input
                      type="checkbox"
                      checked={autoEquipGrant}
                      onChange={(e) => setAutoEquipGrant(e.target.checked)}
                      className="accent-[#4cd964]"
                    />
                    지급 즉시 해당 플레이어의 시작 무기로 장착하기
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        const hasInput = Boolean(
                          gunName.trim() ||
                            gunDetails.trim() ||
                            projDetails.trim() ||
                            projTraitDetails.trim() ||
                            projTraits.length > 0 ||
                            (projShape === 'grenade' && projGrenadeId)
                        );
                        void handleAiDesign(
                          designAttempt + 1,
                          hasInput
                            ? {
                                gunName: gunName.trim(),
                                details: gunDetails.trim(),
                                projectileDetails: projDetails.trim() || undefined,
                                projShape,
                                projGrenadeId: projShape === 'grenade' ? projGrenadeId : undefined,
                                projTraits,
                                projTraitDetails: projTraitDetails.trim() || undefined,
                              }
                            : selectedJob
                            ? {
                                gunName: selectedJob.gunName,
                                details: selectedJob.details,
                                projectileDetails: selectedJob.projectileDetails,
                                projShape: (selectedJob.projShape as ProjectileShape) || 'auto',
                                projGrenadeId: selectedJob.projGrenadeId,
                                projTraits: selectedJob.projTraits,
                                projTraitDetails: selectedJob.projTraitDetails,
                              }
                            : undefined
                        );
                      }}
                      className="flex-1 rounded-xl border border-[#fb923c]/60 bg-[#fb923c]/15 px-3 py-2 text-xs font-extrabold text-[#fdba74] hover:bg-[#fb923c]/25 disabled:opacity-45"
                    >
                      {busyKey === 'ai-queue' ? '⏳ 요청 중...' : `🔄 다시 만들기 (${designCount}개)`}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !targetUserId}
                      onClick={() => void handleGrantDraftGun(false)}
                      className="flex-1 rounded-xl border border-[#4cd964] bg-[#22c55e] px-3 py-2 text-xs font-extrabold text-[#081b0f] hover:bg-[#4ade80] disabled:opacity-45"
                    >
                      {busyKey === 'ai-grant'
                        ? '지급 중...'
                        : `🎁 ${selectedUser ? `${selectedUser.nick || selectedUser.id}` : '대상'}에게 이 시안 지급`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          );
        })()}

        {aiJobs.length > 0 && (
          <div className="rounded-xl border border-[#3a4270] bg-[#111526]/95 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold text-white/90">📦 서버 백그라운드 AI 설계 기록 ({aiJobs.length})</span>
              <span className="text-[10px] text-white/50">나가도 유지 · 클릭 시 3D 미리보기</span>
            </div>
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {aiJobs.map((job) => {
                const isSel = selectedJobId === job.jobId;
                const label = job.gun?.n || job.gunName || job.details.slice(0, 24);
                const statusBadge =
                  job.status === 'running'
                    ? 'bg-[#c084fc]/25 text-[#e9d5ff]'
                    : job.status === 'queued'
                    ? 'bg-white/10 text-white/75'
                    : job.status === 'failed'
                    ? 'bg-[#ff5a5f]/20 text-[#fca5a5]'
                    : job.granted
                    ? 'bg-[#4cd964]/20 text-[#86efac]'
                    : 'bg-[#ffd166]/20 text-[#fde68a]';
                const statusText =
                  job.status === 'running'
                    ? '설계중…'
                    : job.status === 'queued'
                    ? '대기중'
                    : job.status === 'failed'
                    ? '실패'
                    : job.granted
                    ? '지급완료'
                    : '완성됨';

                return (
                  <div
                    key={job.jobId}
                    className={[
                      'flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs',
                      isSel
                        ? 'border-[#c084fc] bg-[#211c42]/90'
                        : 'border-white/10 bg-[#0d111e] hover:border-white/25',
                    ].join(' ')}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectAiJob(job)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      {job.gun && (
                        <span
                          className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-white/40"
                          style={{ backgroundColor: job.gun.c }}
                        />
                      )}
                      <span className="truncate font-bold text-white">{label}</span>
                      {getJobGuns(job).length > 1 && (
                        <span className="shrink-0 rounded bg-[#a855f7]/25 px-1.5 py-0.5 text-[10px] font-bold text-[#e9d5ff]">
                          {getJobGuns(job).length}개 시안
                        </span>
                      )}
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${statusBadge}`}>
                        {statusText}
                      </span>
                      {job.targetUserId && (
                        <span className="truncate text-[10px] text-white/55">
                          → {job.targetNick || job.targetUserId}
                        </span>
                      )}
                      <span className="shrink-0 text-[10px] text-white/40">#{job.attempt}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `ai-del-${job.jobId}`}
                      onClick={() => void handleDeleteAiJob(job.jobId)}
                      className="shrink-0 rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-white/60 hover:border-[#ff5a5f] hover:text-[#fca5a5]"
                    >
                      삭제
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderSettingsTab = () => (
    <div className="space-y-4 text-left">
      <div className="rounded-xl border border-[#3a4270] bg-[#14182b] p-4 shadow-lg">
        <h3 className="m-0 text-sm font-extrabold text-[#ffd166]">⚙️ 관리자 계정 설정 (아이디 · 이메일 · 비밀번호 변경)</h3>
        <p className="mt-1 text-xs text-white/70">
          관리자 아이디, 구글 로그인 이메일(예: 2418a16@sc.gyo6.net), 또는 관리자 비밀번호를 언제든지 변경할 수 있습니다.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-white/80">관리자 아이디 (username)</label>
            <input
              type="text"
              maxLength={16}
              value={adminIdInput}
              onChange={(e) => setAdminIdInput(e.target.value)}
              placeholder="예: applepie_com"
              className="w-full rounded-xl border border-[#3a4270] bg-[#0f1220] px-3 py-2 text-xs text-white outline-none focus:border-[#ffd166]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-white/80">관리자 구글 이메일 (Google Login Match)</label>
            <input
              type="email"
              maxLength={80}
              value={adminEmailInput}
              onChange={(e) => setAdminEmailInput(e.target.value)}
              placeholder="예: 2418a16@sc.gyo6.net"
              className="w-full rounded-xl border border-[#3a4270] bg-[#0f1220] px-3 py-2 text-xs text-white outline-none focus:border-[#ffd166]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-white/80">새 비밀번호 (변경 시에만 입력)</label>
            <input
              type="password"
              maxLength={40}
              value={adminPasswordInput}
              onChange={(e) => setAdminPasswordInput(e.target.value)}
              placeholder="새 비밀번호 (4자 이상)"
              className="w-full rounded-xl border border-[#3a4270] bg-[#0f1220] px-3 py-2 text-xs text-white outline-none focus:border-[#ffd166]"
            />
          </div>

          <button
            type="button"
            disabled={busyKey !== null}
            onClick={async () => {
              setBusyKey('admin-config');
              setFeedback(null);
              const res = await net.updateAdminConfig({
                adminId: adminIdInput.trim() || undefined,
                adminEmail: adminEmailInput.trim() || undefined,
                password: adminPasswordInput.trim() || undefined,
              });
              setBusyKey(null);
              if (res.error) {
                setFeedback({ kind: 'err', text: res.error });
              } else {
                setFeedback({ kind: 'ok', text: '관리자 설정이 성공적으로 저장되었어요!' });
                setAdminPasswordInput('');
                onSelfSynced?.();
              }
            }}
            className="rounded-xl border border-[#ffd166] bg-[#ffd166] px-4 py-2 text-xs font-extrabold text-[#1a1a1a] hover:bg-[#ffe08a] disabled:opacity-50"
          >
            {busyKey === 'admin-config' ? '저장 중…' : '💾 설정 저장하기'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060812]/90 p-3">
      <div className="flex max-h-[92vh] w-full max-w-[840px] flex-col overflow-hidden rounded-2xl border-2 border-[#3a4270] bg-[#0f1220] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2a3154] bg-[#161b30] px-4 py-3">
          <div className="text-left">
            <h2 className="m-0 text-lg font-extrabold text-[#ffd166]">🛡️ 관리자 관제 패널</h2>
            <p className="m-0 text-xs text-white/70">
              {overview
                ? `접속 계정 ${overview.onlineUsersCount}명 · 게스트 ${overview.onlineGuests}명 · 총 가입 ${overview.users.length}명 · 활성 방 ${overview.rooms.length}개`
                : '불러오는 중...'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void refresh(false)}
              className="rounded-xl border border-[#3a4270] bg-[#1d2238] px-3 py-1.5 text-xs font-bold text-white hover:border-[#ffd166] disabled:opacity-50"
            >
              {loading ? '새로고침…' : '🔄 새로고침'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#ffd166] bg-[#ffd166] px-3 py-1.5 text-xs font-extrabold text-[#1a1a1a]"
            >
              닫기
            </button>
          </div>
        </div>

        <div className="border-b border-[#2a3154] bg-[#13172a] px-4 py-3">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={160}
              placeholder="접속 중인 모든 플레이어에게 실시간 공지 보내기..."
              value={announceText}
              onChange={(e) => setAnnounceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAnnounce();
              }}
              className="min-w-0 flex-1 rounded-xl border border-[#3a4270] bg-[#0f1220] px-3 py-2 text-sm text-white outline-none focus:border-[#ffd166]"
            />
            <button
              type="button"
              disabled={busyKey !== null || !announceText.trim()}
              onClick={() => void handleAnnounce()}
              className="shrink-0 rounded-xl border border-[#ffd166] bg-[#ffd166] px-4 py-2 text-xs font-extrabold text-[#1a1a1a] disabled:opacity-40"
            >
              📢 전체 공지
            </button>
          </div>
          {feedback && (
            <div
              className={[
                'mt-2 rounded-lg border px-3 py-1.5 text-left text-xs font-semibold',
                feedback.kind === 'ok'
                  ? 'border-[#4cd964]/50 bg-[#4cd964]/15 text-[#a7f3d0]'
                  : 'border-[#ff5a5f]/50 bg-[#ff5a5f]/15 text-[#fecaca]',
              ].join(' ')}
            >
              {feedback.text}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a3154] px-4 py-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `전체 (${overview?.users.length ?? 0})`],
                ['online', `🟢 접속중 (${overview?.users.filter((u) => u.online).length ?? 0})`],
                ['rooms', `🎮 활성 방 (${overview?.rooms.length ?? 0})`],
                ['banned', `🚫 차단됨 (${overview?.users.filter((u) => u.banned).length ?? 0})`],
                [
                  'ai-gun',
                  hasActiveAiJob
                    ? `🤖 AI 총기 제작 (⏳${aiJobs.filter((j) => j.status === 'queued' || j.status === 'running').length})`
                    : aiJobs.length > 0
                    ? `🤖 AI 총기 제작 (${aiJobs.length})`
                    : '🤖 AI 총기 제작',
                ],
                ['settings', '⚙️ 관리자 설정'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={[
                  'rounded-lg border px-2.5 py-1 text-xs font-bold',
                  tab === k
                    ? k === 'ai-gun'
                      ? 'border-[#c084fc] bg-[#9333ea] text-white'
                      : k === 'settings'
                      ? 'border-[#38bdf8] bg-[#0ea5e9] text-white'
                      : 'border-[#ffd166] bg-[#ffd166] text-[#1a1a1a]'
                    : 'border-[#3a4270] bg-[#1d2238] text-white/85 hover:border-[#5561a0]',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          {tab !== 'rooms' && tab !== 'ai-gun' && tab !== 'settings' && (
            <input
              type="text"
              placeholder="아이디 / 닉네임 검색"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-44 rounded-lg border border-[#3a4270] bg-[#161b30] px-2.5 py-1 text-xs text-white outline-none focus:border-[#ffd166]"
            />
          )}
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {tab === 'ai-gun' ? (
            renderAiGunDesigner()
          ) : tab === 'settings' ? (
            renderSettingsTab()
          ) : tab === 'rooms' ? (
            !overview || overview.rooms.length === 0 ? (
              <div className="py-10 text-center text-sm text-white/55">현재 열린 멀티플레이 방이 없어요.</div>
            ) : (
              overview.rooms.map((rm) => (
                <div key={rm.room} className="rounded-xl border border-[#3a4270] bg-[#161b30]/85 p-3 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold text-[#ffd166]">
                        {rm.room.startsWith('p-') ? '⚔️ PvP 방' : '🤝 협동 방'} · 코드: {rm.room.replace(/^[gp]-/, '')}
                      </span>
                      <span className="ml-2 text-xs text-white/70">({rm.peers.length}명)</span>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() =>
                        void runAction(
                          `room-${rm.room}`,
                          () => net.adminCloseRoom(rm.room),
                          `방 ${rm.room.replace(/^[gp]-/, '')}을(를) 종료했어요.`
                        )
                      }
                      className="rounded-lg border border-[#ff5a5f]/60 bg-[#ff5a5f]/15 px-2.5 py-1 text-xs font-bold text-[#ff9aa2] hover:bg-[#ff5a5f]/25 disabled:opacity-40"
                    >
                      방 강제 종료
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {rm.peers.map((p) => (
                      <span
                        key={p.peer}
                        className="rounded-lg border border-white/10 bg-[#0f1220] px-2 py-1 text-xs text-white/85"
                      >
                        {p.nick} {p.userId ? `(@${p.userId})` : ''} · {p.st === 'play' ? `플레이중 Lv.${p.lv} (${p.k}킬)` : '대기실'}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )
          ) : filteredUsers.length === 0 ? (
            <div className="py-10 text-center text-sm text-white/55">조건에 맞는 플레이어가 없어요.</div>
          ) : (
            filteredUsers.map(renderUserCard)
          )}
        </div>
      </div>
    </div>
  );
};


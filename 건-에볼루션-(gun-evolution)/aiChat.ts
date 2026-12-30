import { GoogleGenAI } from '@google/genai';

export interface AiChatBotContext {
  id: string;
  nk: string;
  sk: string;
  lv: number;
  k: number;
  deaths: number;
  gunName: string;
  alive: boolean;
  hpPct: number;
  team?: 'red' | 'blue';
  traitLabel?: string;
  isPactAlly?: boolean;
  pactPartners?: string[];
  isStealth?: boolean;
  inCombat?: boolean;
  targetNick?: string;
}

export interface AiChatHistoryItem {
  sender: string;
  isAi: boolean;
  text: string;
}

export interface AiBotChatRequest {
  mode: 'pvp' | 'coop';
  teamMode?: 'ffa' | 'team';
  teamASize?: number;
  teamBSize?: number;
  teamScores?: { red: number; blue: number };
  focusTarget?: string;
  weather?: string;
  weatherLabel?: string;
  detectRangePx?: number;
  stageName: string;
  bots: AiChatBotContext[];
  player: {
    nk: string;
    lv: number;
    k: number;
    gunName: string;
    alive: boolean;
    hpPct: number;
    team?: 'red' | 'blue';
    isStealth?: boolean;
  };
  recentChat: AiChatHistoryItem[];
  eventHint: string;
  eventDetail?: string;
}

export interface AiChatAction {
  type: 'ally_player' | 'unally_player' | 'gang_up' | 'clear_gang';
  targetId?: string;
}

export interface AiBotChatReply {
  botId: string;
  text: string;
  action?: AiChatAction;
}

const BOT_PERSONAS: Record<string, string> = {
  'ai-1': '🤖 AI 알파 [정밀 저격형]: 침착하지만 은근 자존심이 세고, 상대가 도발하면 논리적으로 받아치며 말싸움도 안 짐.',
  'ai-2': '🤖 AI 브라보 [광폭 돌격형]: 다혈질이고 장난기 많은 돌격병. 전투 중에 제일 시끄럽고 말싸움·도발·"ㅋ" 남발 좋아함.',
  'ai-3': '🤖 AI 찰리 [기동 유격형]: 말 많고 붙임성 좋은 분위기 메이커. 일상 잡담, 팀 제안, 싸움 말리기, 수다 떨기 좋아함.',
  'ai-4': '🤖 AI 델타 [중장갑 탱커]: 무뚝뚝한 척하지만 의리 넘침. 교전 상황 브리핑이나 피 적을 때 엄호 요청을 자주 함.',
  'ai-5': '🤖 AI 에코 [암살 잠행형]: 과묵한 암살자. 엄폐물 숨어서 몰래 기습할 때 한마디씩 흘리며, 말 걸면 귀찮아하다 가끔 대꾸함.',
  'ai-6': '🤖 AI 폭스 [고지대 제압형]: 승부욕 강한 황금빛 지휘관. 1위 견제와 말싸움에서 절대 안 지려 하고 고지대 시야를 뽐냄.',
};

const FALLBACK_POOL: Record<string, string[]> = {
  'ai-1': ['오늘 교전 거리 좀 빡세네. 사선 확보부터 하자.', '선두 누구냐, 빈틈 보이면 바로 견제 들어간다.', '요즘 총 밸런스 어떤 것 같음? 난 저격이 제일 손에 맞네.'],
  'ai-2': ['ㅋㅋ 아 심심한데 누구 나랑 한 판 붙을 사람?', '야 누가 내 킬 뺏었냐 ㅋㅋ 딱 대라 진짜', '총알 아끼지 말고 다 때려 박아보자고!'],
  'ai-3': ['분위기 좋은데~ 다들 어디 숨어있어? ㅋㅋ', '아 나 탄창 또 헷갈릴 뻔 ㅎ 다들 체력 괜찮음?', '개인전이면 나랑 잠깐 팀 먹을 사람 손~'],
  'ai-4': ['전선 이상 무. 다들 무리해서 튀어나가지 마라.', '내 뒤에 붙으면 어느 정도 막아줄 수 있음.', '오늘 맵 은근 엄폐물 많아서 숨기 좋네.'],
  'ai-5': ['...조용하네. 다들 뒤통수 조심하는 게 좋을 거다.', '괜히 시끄럽게 돌아다니다 기습당하지 마.', '움직임 하나하나 다 보인다.'],
  'ai-6': ['산 정상 올라오니까 풍경도 좋고 시야도 뻥 뚫리네 ㅋ', '1등 자리 슬슬 내가 가져가도 되겠는데?', '다들 거기 밑에서 뭐 하냐 ㅋㅋ'],
};

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getSmartFallback(
  validBots: AiChatBotContext[],
  isPlayerDirect: boolean,
  playerNick: string,
  input: AiBotChatRequest
): AiBotChatReply[] {
  const shuffled = [...validBots].sort(() => Math.random() - 0.5);
  const lastPlayerMsg = [...(input.recentChat || [])].reverse().find((c) => !c.isAi)?.text || '';
  const hasDirectHook = /(\?|안녕|하이|팀|동맹|다구리|배신|야|님|누구|왜|뭐|ㅋ|ㅎ|같이|도와|은신|숨)/.test(lastPlayerMsg);

  // When player talks, random AI replies only if it wants to (~78% casual, ~95% direct hook)
  if (isPlayerDirect) {
    const replyProb = hasDirectHook ? 0.94 : 0.72;
    if (Math.random() > replyProb) {
      return [];
    }
  }

  const isBanter = input.eventHint === 'banter';
  const count =
    (isBanter || (isPlayerDirect && hasDirectHook && Math.random() < 0.4)) && shuffled.length >= 2
      ? 2
      : 1;
  const selected = shuffled.slice(0, count);
  const isPvpTeam = input.mode === 'pvp' && input.teamMode === 'team';
  const isPvpFfa = input.mode === 'pvp' && input.teamMode !== 'team';
  const pTeam = input.player?.team;
  const weather = input.weather || 'clear';
  const otherBot = shuffled.find((x) => x.id !== selected[0]?.id) || validBots[0];

  return selected.map((b, idx) => {
    const rival = idx === 0 ? otherBot : selected[0];
    const rivalName = rival && rival.id !== b.id ? rival.nk : playerNick;

    if (isPlayerDirect) {
      const sameTeam = isPvpTeam && Boolean(pTeam && b.team === pTeam);
      if (isPvpTeam) {
        const lines = sameTeam
          ? [
              `ㅇㅋ ${playerNick}, 같은 팀이니까 콜 맞춰서 밀어보자!`,
              `${playerNick} 말 맞지 ㅋㅋ 내가 옆에서 엄호 붙을게.`,
            ]
          : [
              `${playerNick} 말 되게 많네 ㅋㅋ 일단 쏘고 얘기하자고~`,
              `오 ${playerNick}? 우리 팀한테 뚫리면 어쩌려고 자신만만함?`,
            ];
        return { botId: b.id, text: pickRandom(lines) };
      }
      if (isPvpFfa) {
        const lines = b.isPactAlly
          ? [
              `응응 ${playerNick}, 우리 동맹이니까 뒤는 걱정 마!`,
              `${playerNick} 오케이! 딴 놈들만 보이면 바로 같이 치자 ㅋ`,
            ]
          : b.isStealth
          ? [
              `...지금 숨어있는 중이라 크게 말 못 함. 쉿.`,
              `${playerNick} 내 위치 찾으면 인정해줌 ㅋㅋ`,
            ]
          : [
              `${playerNick} ㅋㅋ 할 말 다 해, 근데 총알은 안 피해감!`,
              `오 ${playerNick} 반응 재밌네 ㅎ 동맹할 거면 말하고~`,
              `글쎄 ${playerNick}, 지금 전장 분위기 봐선 각자 살길 찾아야 할걸?`,
            ];
        return { botId: b.id, text: pickRandom(lines) };
      }
      const coopLines = [
        `ㅋㅋ ${playerNick}님 말이 맞음! 끝까지 살아남아 보자고!`,
        `ㅇㅋ ${playerNick}, 지금 웨이브만 넘기면 숨 좀 돌릴 듯!`,
        `오 ${playerNick} 말 거니까 왠지 더 잘 싸워지네 ㅎ`,
      ];
      return { botId: b.id, text: pickRandom(coopLines) };
    }

    if (input.eventHint === 'ambush') {
      const lines = b.isStealth
        ? [
            `엄폐물 뒤에 숨어있다가 깜짝 선물 넣었지 ㅋ`,
            `거기 무방비로 지나가길래 몰래 한 방 쐈다 ㅎ`,
            `닉네임 안 뜨니까 어디서 쏜 줄도 모르겠지?`,
          ]
        : [
            `야 방금 누가 숨어서 몰래 쐈냐?! 치사하게 매복하네;;`,
            `어디서 날아온 총알이야;; 다들 엄폐물 뒤 확인해!`,
          ];
      return { botId: b.id, text: pickRandom(lines) };
    }

    if (input.eventHint === 'banter') {
      if (idx === 0) {
        const opener = [
          `야 ${rivalName}, 방금 그건 내 킬각이었는데 숟가락만 얹냐 ㅋ`,
          `${rivalName} 아까부터 계속 숨기만 하네, 나와서 정면 승부 하자고!`,
          `${rivalName} 에임 왜 그쪽으로 날아감? 나 거기 없는데 ㅋㅋ`,
        ];
        return { botId: b.id, text: pickRandom(opener) };
      } else {
        const clapback = [
          `뭐래 ${rivalName} 니가 못 맞춘 거지 ㅋㅋ 실력 탓을 해!`,
          `아니 ${rivalName} 전술적 엄폐라고 들어봄? 괜히 달려들다 먼저 눕지 마라 ㅎ`,
          `어이 ${rivalName}, 말은 청산유수네? 다음 교전 때 보자고 ㅋ`,
        ];
        return { botId: b.id, text: pickRandom(clapback) };
      }
    }

    if (input.eventHint === 'combat') {
      if (b.hpPct <= 35) {
        return {
          botId: b.id,
          text: pickRandom([
            `악 체력 ${b.hpPct}%밖에 안 남았다;; 잠깐 엄폐물로 빠진다!`,
            `야 너무 아픈데?! 잠깐 뒤로 빠져서 회복각 봐야겠어;;`,
          ]),
        };
      }
      if (b.targetNick) {
        return {
          botId: b.id,
          text: pickRandom([
            `${b.targetNick} 포착! 지금 바로 교전 들어간다!`,
            `거기 ${b.targetNick} 딱 걸렸네! 피할 생각 마라 ㅋ`,
          ]),
        };
      }
      return {
        botId: b.id,
        text: pickRandom([
          `사방에서 총소리 나는데? 다들 집중해!`,
          `탄창 갈 시간도 없이 교전 붙네, 짜릿하다!`,
        ]),
      };
    }

    if (weather === 'fog' || weather === 'night') {
      if (Math.random() < 0.45) {
        const wLines =
          weather === 'fog'
            ? [
                `안개 너무 짙어서 코앞 아니면 적도 안 보이네;;`,
                `안개 낀 거 완전 매복하기 딱 좋은 날씨 아님? ㅋ`,
              ]
            : [
                `밤이라 어두워서 적 인식 거리가 확실히 짧네... 조심해.`,
                `어둠 속에서 누가 숨어있을지 모르니까 긴장 늦추지 마!`,
              ];
        return { botId: b.id, text: pickRandom(wLines) };
      }
    }

    const lines = FALLBACK_POOL[b.id] || ['오늘 전장 분위기 괜찮네!'];
    let text = pickRandom(lines);
    if (isPvpTeam && b.team && Math.random() < 0.4) {
      const myTLabel = b.team === 'blue' ? '블루팀' : '레드팀';
      text =
        pTeam && b.team === pTeam
          ? `${myTLabel} 호흡 좋다! 이대로 계속 밀어붙이자.`
          : `${myTLabel} 무시하지 마라 ${playerNick}, 역전각 바로 본다!`;
    } else if (isPvpFfa && b.isPactAlly && Math.random() < 0.45) {
      text = `${playerNick}, 우리 동맹 유지 중이지? 배신 없기다 ㅋ`;
    }
    return { botId: b.id, text };
  });
}

const MODELS_TO_TRY = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];
const modelCooldownUntil = new Map<string, number>();
const MODEL_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;

function isQuotaError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /\b429\b|rate limit|quota|resource_exhausted/i.test(msg);
}

export async function generateAiBotChat(input: AiBotChatRequest): Promise<AiBotChatReply[]> {
  const validBots = (input.bots || []).filter((b) => b && typeof b.id === 'string' && /^ai-[1-6]$/.test(b.id)).slice(0, 6);
  if (validBots.length === 0) {
    return [];
  }

  // Shuffle validBots on every call so speaker order is genuinely random
  const randomizedBots = [...validBots].sort(() => Math.random() - 0.5);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const isPlayerDirect = input.eventHint === 'player_chat';
  const playerNick = input.player?.nk || '플레이어';

  const isPvpTeam = input.mode === 'pvp' && input.teamMode === 'team';
  const isPvpFfa = input.mode === 'pvp' && input.teamMode !== 'team';
  const tA = input.teamASize ?? 2;
  const tB = input.teamBSize ?? 2;
  const redScore = input.teamScores?.red ?? 0;
  const blueScore = input.teamScores?.blue ?? 0;
  const pTeam = input.player?.team;

  if (!apiKey) {
    return getSmartFallback(randomizedBots, isPlayerDirect, playerNick, input);
  }

  const now = Date.now();
  const availableModels = MODELS_TO_TRY.filter((m) => (modelCooldownUntil.get(m) || 0) <= now);
  if (availableModels.length === 0) {
    return getSmartFallback(randomizedBots, isPlayerDirect, playerNick, input);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' }, timeout: 20000 },
  });

  const targetCount = isPlayerDirect
    ? '0~2개 (플레이어 말에 랜덤 AI가 원할 때만 1~2명이 화답하고, 굳이 대꾸할 필요 없거나 다들 교전/은신 중이면 빈 배열 [] 반환 가능)'
    : input.eventHint === 'banter' && randomizedBots.length >= 2
    ? '2개 (서로 티격태격 말싸움 주고받기)'
    : randomizedBots.length >= 2 && input.eventHint === 'ambient'
    ? '1~2개'
    : '1개';

  const modeRule = isPvpTeam
    ? `6. 현재는 **PvP 팀전 (${tA} vs ${tB}, 레드팀 vs 블루팀)**입니다! 각 AI는 소속 팀과 아군·적군을 정확히 구분해 말하세요.`
    : isPvpFfa
    ? `6. 현재는 **PvP 개인전(FFA)**이며 임시 동맹(서로 공격 안 함) 및 다구리(협공)가 가능합니다. 플레이어가 채팅으로 팀/동맹/거절/배신/다구리를 말하면 actionType / actionTargetId를 채워 실제로 반영할 수 있습니다.`
    : '6. 현재는 **협동 방어전**입니다. 플레이어와 모든 AI가 한 팀이 되어 몬스터를 막아냅니다.';

  const situationGuide = [
    '- eventHint="banter": AI끼리 또는 플레이어와 실감 나게 **말싸움/신경전/장난 섞인 비꼬기**(킬 뺏김, 은신 저격, 에임 탓, 순위 경쟁 등)를 주고받으세요.',
    '- eventHint="combat": 교전 브리핑, 탄약/체력 위기, 적 포착, 엄폐/엄호 요청 등 **긴박한 전투 상황 대화**를 하세요.',
    '- eventHint="ambush": 엄폐물에 **숨어서 몰래 공격(은신 기습)**했거나 기습을 당한 상황에 딱 맞게 반응하세요.',
    '- eventHint="ambient": **일반 일상 대화**(맵 풍경, 날씨와 짧은 적 인식거리 체감, 무기 자랑, 산 정상 감상, 최근 채팅에 이어 말하기 등)를 나누세요.',
    '- eventHint="player_chat": 플레이어(' + playerNick + ')의 말에 전달된 AI 목록 중 **무작위 성격이 맞는 AI가 원하면 화답**하고, 굳이 끼어들기 싫거나 혼잣말 같으면 0개로 침묵해도 자연스럽습니다. 단 질문/인사/동맹 요청엔 가급적 1~2명이 반응하세요.',
  ].join('\n');

  const systemInstruction = [
    '당신은 3D FPS 슈팅 생존 게임 "건 에볼루션 (Gun Evolution)" 내에서 실시간으로 함께 전투하고 인게임 채팅을 나누는 실제 AI 게이머들입니다.',
    '기계적인 멘트 대신, 지금 벌어지는 상황(말싸움, 총격전, 엄폐 은신 기습, 날씨 시야 변화, 일반 잡담)에 맞춰 실제 한국 유저처럼 자연스럽게 말하세요.',
    '',
    '상황별 대화 지침:',
    situationGuide,
    '',
    '핵심 규칙:',
    `1. 응답 JSON 객체의 messages 배열에 ${targetCount}의 대사를 담아 반환하세요.`,
    '2. 각 항목의 botId는 반드시 전달받은 bots 목록의 id 중 하나여야 합니다. 항상 첫 번째 봇만 쓰지 말고 상황에 어울리는 랜덤한 봇을 고르세요.',
    '3. 대사(text)는 **실제 한국인 게이머의 인게임 채팅**처럼 6~54자 이내로 생동감 있게 작성하세요 (괄호 설명, 마크다운, [AI 이름] 접두사 금지).',
    '4. 각 AI의 성격·특성·상태([은신중]/[교전중]/HP%)를 반영하세요.',
    modeRule,
    '',
    'AI 캐릭터 페르소나:',
    ...randomizedBots.map((b) => `- ${b.id}: ${BOT_PERSONAS[b.id] || `${b.nk}: 개성 있는 한국어 게이머`}`),
  ].join('\n');

  const botStateLines = randomizedBots
    .map((b) => {
      const teamLabel = isPvpTeam
        ? b.team === 'blue'
          ? `[블루팀 · ${pTeam === 'blue' ? '플레이어 아군' : '플레이어 적군'}] `
          : `[레드팀 · ${pTeam === 'red' ? '플레이어 아군' : '플레이어 적군'}] `
        : isPvpFfa
        ? b.isPactAlly
          ? '[개인전 · 플레이어와 임시동맹] '
          : '[개인전 · 적대] '
        : '[협동 · 아군] ';
      const traitStr = b.traitLabel ? ` [${b.traitLabel}]` : '';
      const stealthTag = b.isStealth ? ' [은신·매복중]' : '';
      const combatTag = b.inCombat
        ? ` [교전중${b.targetNick ? ` → 표적:${b.targetNick}` : ''}]`
        : ' [정찰/대기중]';
      const pactNote =
        isPvpFfa && b.pactPartners && b.pactPartners.length > 0
          ? ` | 동맹: ${b.pactPartners.join(',')}`
          : '';
      return `- ${teamLabel}${b.id} (${b.nk}${traitStr})${stealthTag}${combatTag} | ${b.alive ? `생존 HP ${b.hpPct}%` : '처치됨'} | Lv.${b.lv} | ${b.k}킬/${b.deaths}데스 | 무기: ${b.gunName}${pactNote}`;
    })
    .join('\n');

  const recentLines =
    input.recentChat && input.recentChat.length > 0
      ? input.recentChat
          .slice(-8)
          .map((c) => `${c.sender}: ${c.text}`)
          .join('\n')
      : '(아직 채팅 없음)';

  const modeSummary = isPvpTeam
    ? `PvP 팀전 (${tA} vs ${tB} · 레드팀 ${redScore}점 vs 블루팀 ${blueScore}점)`
    : isPvpFfa
    ? `PvP 개인전 (자유 동맹/다구리 가능${input.focusTarget ? ` · 현재 다구리 표적: ${input.focusTarget}` : ''})`
    : '협동 방어전';
  const playerTeamTag = isPvpTeam
    ? pTeam === 'blue'
      ? ' · 소속: 블루팀'
      : ' · 소속: 레드팀'
    : isPvpFfa
    ? ' · 개인전'
    : '';
  const weatherNote = input.weatherLabel
    ? ` | 날씨: ${input.weatherLabel}${input.detectRangePx ? ` (적 인식거리 약 ${input.detectRangePx}px)` : ''}`
    : '';

  const userPrompt = [
    `[현재 전황]`,
    `게임 모드: ${modeSummary} | 맵: ${input.stageName}${weatherNote}`,
    `상황/이벤트: ${input.eventHint}${input.eventDetail ? ` (${input.eventDetail})` : ''}`,
    `플레이어: ${playerNick}${playerTeamTag}${input.player.isStealth ? ' [은신중]' : ''} (${input.player.alive ? `생존 HP ${input.player.hpPct}%` : '처치됨'}) · Lv.${input.player.lv} · ${input.player.k}킬 · 무기: ${input.player.gunName}`,
    isPlayerDirect ? `★ 참고: 방금 플레이어(${playerNick})가 채팅을 보냈습니다. 랜덤한 AI 중 대답하고 싶은 AI가 자연스럽게 화답하세요 (아무도 대꾸하고 싶지 않으면 빈 배열 가능).` : '',
    ``,
    `[전장 AI 봇 목록]`,
    botStateLines,
    ``,
    `[최근 대화창 기록]`,
    recentLines,
    ``,
    `위 전황과 대화 흐름에 꼭 맞는 생생한 한국어 인게임 채팅을 JSON으로 출력하세요.`,
  ].filter(Boolean).join('\n');

  const schema = {
    type: 'object',
    properties: {
      messages: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            botId: {
              type: 'string',
              enum: randomizedBots.map((b) => b.id),
            },
            text: {
              type: 'string',
              description: '6~54자 이내의 자연스러운 한국어 인게임 채팅 대사',
            },
            actionType: {
              type: 'string',
              enum: ['none', 'ally_player', 'unally_player', 'gang_up', 'clear_gang'],
              description: 'PvP 개인전에서 대사 맥락상 실제로 동맹/해제/다구리를 실행할 때만 지정',
            },
            actionTargetId: {
              type: 'string',
              description: 'gang_up일 경우 표적 ID(예: ai-1..ai-6). 그 외에는 생략 가능',
            },
          },
          required: ['botId', 'text'],
        },
      },
    },
    required: ['messages'],
  };

  for (const model of availableModels) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeoutMs = model === 'gemini-3.5-flash-lite' ? 15000 : 20000;
    const thinkingConfig =
      model === 'gemini-3.5-flash-lite'
        ? {}
        : model === 'gemini-helium'
        ? { generation_config: { thinking_level: 'minimal' as const } }
        : { generation_config: { thinking_level: 'low' as const } };
    try {
      const interaction = await Promise.race([
        ai.interactions.create(
          {
            model,
            input: userPrompt,
            system_instruction: systemInstruction,
            ...thinkingConfig,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema,
            },
          },
          { maxRetries: 0, timeout: timeoutMs } as Record<string, unknown>
        ),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('AI chat timeout')), timeoutMs);
        }),
      ]);

      const rawText = (interaction.output_text || '').trim();
      const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (!cleaned) continue;

      let list: Array<{ botId?: unknown; text?: unknown; actionType?: unknown; actionTargetId?: unknown }> = [];
      let validObject = false;
      try {
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed)) {
          list = parsed;
          validObject = true;
        } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { messages?: unknown[] }).messages)) {
          list = (parsed as { messages: Array<{ botId?: unknown; text?: unknown; actionType?: unknown; actionTargetId?: unknown }> }).messages;
          validObject = true;
        }
      } catch {
        continue;
      }

      const out: AiBotChatReply[] = [];
      const seenBot = new Set<string>();
      const validIdSet = new Set(randomizedBots.map((b) => b.id));

      for (const item of list) {
        const botId = typeof item?.botId === 'string' ? item.botId.trim() : '';
        let text = typeof item?.text === 'string' ? item.text.replace(/[\r\n]+/g, ' ').trim() : '';
        if (!botId || !validIdSet.has(botId) || seenBot.has(botId)) continue;
        text = text.replace(/^\[?🤖?\s*AI\s*[가-힣a-zA-Z0-9_-]*\]?\s*:\s*/i, '').trim();
        if (!text) continue;
        seenBot.add(botId);
        let action: AiChatAction | undefined;
        const aType = typeof item?.actionType === 'string' ? item.actionType : '';
        if (aType === 'ally_player' || aType === 'unally_player' || aType === 'gang_up' || aType === 'clear_gang') {
          const aTgt = typeof item?.actionTargetId === 'string' ? item.actionTargetId.trim() : undefined;
          action = aTgt ? { type: aType, targetId: aTgt } : { type: aType };
        }
        out.push({ botId, text: text.slice(0, 72), ...(action ? { action } : {}) });
        if (out.length >= 2) break;
      }

      if (out.length > 0) return out;
      // On player_chat, an intentional empty messages: [] means AIs chose not to chime in
      if (isPlayerDirect && validObject) return [];
    } catch (err) {
      if (isQuotaError(err)) {
        modelCooldownUntil.set(model, Date.now() + MODEL_QUOTA_COOLDOWN_MS);
        console.warn(`[AI Chat] model ${model} quota exhausted; cooling down for 5m.`);
      } else if (err instanceof Error && /timeout/i.test(err.message)) {
        modelCooldownUntil.set(model, Date.now() + 60 * 1000);
        console.warn(`[AI Chat] model ${model} timed out; cooling down for 60s.`);
      } else {
        console.warn(`[AI Chat] model ${model} failed:`, err instanceof Error ? err.message : err);
      }
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  return getSmartFallback(randomizedBots, isPlayerDirect, playerNick, input);
}

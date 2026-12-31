import type { WeatherMode } from './types';

export interface LocalAiChatBotContext {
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

export interface LocalAiBotChatPayload {
  mode: 'pvp' | 'coop';
  teamMode?: 'ffa' | 'team';
  teamASize?: number;
  teamBSize?: number;
  teamScores?: { red: number; blue: number };
  focusTarget?: string;
  weather?: WeatherMode;
  weatherLabel?: string;
  detectRangePx?: number;
  stageName: string;
  bots: LocalAiChatBotContext[];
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
  recentChat: Array<{ sender: string; isAi: boolean; text: string }>;
  eventHint: string;
  eventDetail?: string;
}

export interface LocalAiBotChatReply {
  botId: string;
  text: string;
  action?: { type: 'ally_player' | 'unally_player' | 'gang_up' | 'clear_gang'; targetId?: string };
}

const FALLBACK_POOL: Record<string, string[]> = {
  'ai-1': [
    '오늘 교전 거리 좀 빡세네. 사선 확보부터 하자.',
    '선두 누구냐, 빈틈 보이면 바로 견제 들어간다.',
    '요즘 총 밸런스 어떤 것 같음? 난 저격이 제일 손에 맞네.',
    '고지대 각만 잘 잡으면 절반은 먹고 들어감.',
  ],
  'ai-2': [
    'ㅋㅋ 아 심심한데 누구 나랑 한 판 붙을 사람?',
    '야 누가 내 킬 뺏었냐 ㅋㅋ 딱 대라 진짜',
    '총알 아끼지 말고 다 때려 박아보자고!',
    '숨어있지 말고 나와서 정면 승부 하자 ㅋ',
  ],
  'ai-3': [
    '분위기 좋은데~ 다들 어디 숨어있어? ㅋㅋ',
    '아 나 탄창 또 헷갈릴 뻔 ㅎ 다들 체력 괜찮음?',
    '개인전이면 나랑 잠깐 팀 먹을 사람 손~',
    '오 이 맵 은근 동선 재밌네 ㅎ',
  ],
  'ai-4': [
    '전선 이상 무. 다들 무리해서 튀어나가지 마라.',
    '내 뒤에 붙으면 어느 정도 막아줄 수 있음.',
    '오늘 맵 은근 엄폐물 많아서 숨기 좋네.',
    '교전 길어지니까 탄약 관리 잘해.',
  ],
  'ai-5': [
    '...조용하네. 다들 뒤통수 조심하는 게 좋을 거다.',
    '괜히 시끄럽게 돌아다니다 기습당하지 마.',
    '움직임 하나하나 다 보인다.',
    '안 보인다고 없는 게 아니다.',
  ],
  'ai-6': [
    '산 정상 올라오니까 풍경도 좋고 시야도 뻥 뚫리네 ㅋ',
    '1등 자리 슬슬 내가 가져가도 되겠는데?',
    '다들 거기 밑에서 뭐 하냐 ㅋㅋ',
    '위에서 내려다보니까 다 보이네 ㅎ',
  ],
};

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateLocalAiBotChat(input: LocalAiBotChatPayload): LocalAiBotChatReply[] {
  const validBots = (input.bots || [])
    .filter((b) => b && typeof b.id === 'string' && /^ai-[1-6]$/.test(b.id))
    .slice(0, 6);
  if (validBots.length === 0) return [];

  const shuffled = [...validBots].sort(() => Math.random() - 0.5);
  const isPlayerDirect = input.eventHint === 'player_chat';
  const playerNick = input.player?.nk || '플레이어';
  const lastPlayerMsg = [...(input.recentChat || [])].reverse().find((c) => !c.isAi)?.text || '';
  const hasDirectHook = /(\?|안녕|하이|팀|동맹|다구리|배신|야|님|누구|왜|뭐|ㅋ|ㅎ|같이|도와|은신|숨)/.test(
    lastPlayerMsg
  );

  if (isPlayerDirect) {
    const replyProb = hasDirectHook ? 0.94 : 0.72;
    if (Math.random() > replyProb) return [];
  }

  const isPvpTeam = input.mode === 'pvp' && input.teamMode === 'team';
  const isPvpFfa = input.mode === 'pvp' && input.teamMode !== 'team';
  const pTeam = input.player?.team;
  const weather = input.weather || 'clear';

  // Detect explicit FFA diplomacy intents from player's message
  if (isPlayerDirect && isPvpFfa && lastPlayerMsg) {
    if (/(배신|동맹\s*(해제|끝|파기)|팀\s*(해제|끝|깨))/.test(lastPlayerMsg)) {
      const ally = shuffled.find((b) => b.isPactAlly) || shuffled[0];
      return [
        {
          botId: ally.id,
          text: pickRandom([
            `야 ${playerNick}, 갑자기 동맹을 깨냐? 좋아 그럼 이제 적이다 ㅋ`,
            `ㅇㅋ ${playerNick}, 약속 끝났으면 이제 서로 봐주기 없음!`,
          ]),
          action: { type: 'unally_player' },
        },
      ];
    }
    if (/(동맹|팀\s*하자|팀\s*먹|같이\s*(가|싸우|하))/.test(lastPlayerMsg)) {
      const candidate = shuffled.find((b) => !b.isPactAlly) || shuffled[0];
      return [
        {
          botId: candidate.id,
          text: pickRandom([
            `ㅇㅋ ${playerNick}, 나랑 잠깐 동맹 먹자! 뒤는 내가 봐줄게 ㅋ`,
            `좋았어 ${playerNick}, 일단 둘이서 딴 놈들부터 정리하자고!`,
          ]),
          action: { type: 'ally_player' },
        },
      ];
    }
    if (/(다구리|집중\s*공격|협공)/.test(lastPlayerMsg)) {
      const mentioned = validBots.find((b) => lastPlayerMsg.includes(b.nk));
      const target = mentioned || shuffled.find((b) => !b.isPactAlly) || shuffled[0];
      const speaker = shuffled.find((b) => b.id !== target.id) || shuffled[0];
      if (target && speaker && target.id !== speaker.id) {
        return [
          {
            botId: speaker.id,
            text: `ㅇㅋ 지금부터 ${target.nk} 집중 견제 들어간다!`,
            action: { type: 'gang_up', targetId: target.id },
          },
        ];
      }
    }
  }

  const isBanter = input.eventHint === 'banter';
  const count =
    (isBanter || (isPlayerDirect && hasDirectHook && Math.random() < 0.4)) && shuffled.length >= 2 ? 2 : 1;
  const selected = shuffled.slice(0, count);
  const otherBot = shuffled.find((x) => x.id !== selected[0]?.id) || validBots[0];

  return selected.map((b, idx) => {
    const rival = idx === 0 ? otherBot : selected[0];
    const rivalName = rival && rival.id !== b.id ? rival.nk : playerNick;

    if (isPlayerDirect) {
      if (/(안녕|하이|ㅎㅇ|반가)/.test(lastPlayerMsg)) {
        return {
          botId: b.id,
          text: pickRandom([
            `오 ${playerNick} 하이! 오늘 제대로 한 판 붙어보자고 ㅋ`,
            `${playerNick} 반가워~ 어디서 교전 붙어볼까?`,
            `하이 ${playerNick}! 방심하다 기습당하지 않게 조심해 ㅎ`,
          ]),
        };
      }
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
      return {
        botId: b.id,
        text: pickRandom([
          `ㅋㅋ ${playerNick}님 말이 맞음! 끝까지 살아남아 보자고!`,
          `ㅇㅋ ${playerNick}, 지금 웨이브만 넘기면 숨 좀 돌릴 듯!`,
          `오 ${playerNick} 말 거니까 왠지 더 잘 싸워지네 ㅎ`,
        ]),
      };
    }

    if (input.eventHint === 'ambush') {
      const lines = b.isStealth
        ? [
            '엄폐물 뒤에 숨어있다가 깜짝 선물 넣었지 ㅋ',
            '거기 무방비로 지나가길래 몰래 한 방 쐈다 ㅎ',
            '닉네임 안 뜨니까 어디서 쏜 줄도 모르겠지?',
          ]
        : [
            '야 방금 누가 숨어서 몰래 쐈냐?! 치사하게 매복하네;;',
            '어디서 날아온 총알이야;; 다들 엄폐물 뒤 확인해!',
          ];
      return { botId: b.id, text: pickRandom(lines) };
    }

    if (input.eventHint === 'banter') {
      if (idx === 0) {
        return {
          botId: b.id,
          text: pickRandom([
            `야 ${rivalName}, 방금 그건 내 킬각이었는데 숟가락만 얹냐 ㅋ`,
            `${rivalName} 아까부터 계속 숨기만 하네, 나와서 정면 승부 하자고!`,
            `${rivalName} 에임 왜 그쪽으로 날아감? 나 거기 없는데 ㅋㅋ`,
          ]),
        };
      }
      return {
        botId: b.id,
        text: pickRandom([
          `뭐래 ${rivalName} 니가 못 맞춘 거지 ㅋㅋ 실력 탓을 해!`,
          `아니 ${rivalName} 전술적 엄폐라고 들어봄? 괜히 달려들다 먼저 눕지 마라 ㅎ`,
          `어이 ${rivalName}, 말은 청산유수네? 다음 교전 때 보자고 ㅋ`,
        ]),
      };
    }

    if (input.eventHint === 'combat') {
      if (b.hpPct <= 35) {
        return {
          botId: b.id,
          text: pickRandom([
            `악 체력 ${b.hpPct}%밖에 안 남았다;; 잠깐 엄폐물로 빠진다!`,
            '야 너무 아픈데?! 잠깐 뒤로 빠져서 회복각 봐야겠어;;',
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
          '사방에서 총소리 나는데? 다들 집중해!',
          '탄창 갈 시간도 없이 교전 붙네, 짜릿하다!',
        ]),
      };
    }

    if ((weather === 'fog' || weather === 'night') && Math.random() < 0.45) {
      const wLines =
        weather === 'fog'
          ? [
              '안개 너무 짙어서 코앞 아니면 적도 안 보이네;;',
              '안개 낀 거 완전 매복하기 딱 좋은 날씨 아님? ㅋ',
            ]
          : [
              '밤이라 어두워서 적 인식 거리가 확실히 짧네... 조심해.',
              '어둠 속에서 누가 숨어있을지 모르니까 긴장 늦추지 마!',
            ];
      return { botId: b.id, text: pickRandom(wLines) };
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

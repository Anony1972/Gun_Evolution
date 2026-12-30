import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { net } from '../game/net';

interface PWAInstallButtonProps {
  visible: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ visible }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  if (isInstalled || !visible) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setJustInstalled(true);
        return;
      }
    }
    setGuideOpen(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';
  const isFileApp = typeof window !== 'undefined' && window.location.protocol === 'file:';
  const iconSrc =
    (typeof window !== 'undefined' && (window as unknown as { __GUN_EVO_ICON__?: string }).__GUN_EVO_ICON__) ||
    '/icon-192.png';
  const baseApi = net.getApiBaseUrl();
  const exportHtmlUrl = !isFileApp
    ? `${baseApi || ''}/api/export-html`
    : baseApi
    ? `${baseApi}/api/export-html`
    : '';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="fixed top-10 right-3 z-40 flex items-center gap-1.5 rounded-[12px] border-2 border-[#ffd166]/80 bg-[#161b30]/95 px-3 py-2 text-xs font-bold text-[#ffd166] shadow-lg backdrop-blur-md transition hover:border-[#ffd166] hover:bg-[#1f2642] active:scale-[0.97]"
        title="홈 화면·바탕화면에 앱으로 설치하기"
      >
        <span>📲</span>
        <span>{justInstalled ? '설치 완료!' : '앱 설치'}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060812]/80 p-4 backdrop-blur-sm"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-[#3a4270] bg-[#14182b] p-5 text-left text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={iconSrc}
                  alt="건 에볼루션"
                  className="h-9 w-9 rounded-lg border border-white/15 object-cover"
                />
                <div>
                  <h3 className="text-base font-extrabold text-[#ffd166]">
                    📲 건 에볼루션 앱 설치 방법
                  </h3>
                  <p className="text-[11px] text-white/65">
                    앱·웹 어디서 실행해도 멀티플레이가 연결돼요
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="rounded-lg border border-white/20 px-2.5 py-1 text-xs font-bold text-white/75 hover:border-[#ffd166] hover:text-white"
              >
                ✕
              </button>
            </div>

            {isInIframe && (
              <div className="mt-3 rounded-xl border border-[#ffd166]/50 bg-[#ffd166]/10 p-3 text-xs leading-relaxed text-[#ffe6a3]">
                <div className="font-bold text-[#ffd166]">
                  💡 지금 미리보기 창(iframe) 안에서 열려 있어요!
                </div>
                <p className="mt-1 opacity-95">
                  미리보기 창 안에서는 브라우저의 앱 설치 버튼이 가려질 수 있습니다. 아래 링크로{' '}
                  <b>새 탭에서 앱 주소</b>를 연 뒤 설치해 주세요.
                </p>
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#ffd166] px-3 py-1.5 text-xs font-extrabold text-[#14182b] hover:brightness-105"
                >
                  ↗️ 새 탭에서 앱 열기
                </a>
              </div>
            )}

            <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-white/90">
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) {
                      setJustInstalled(true);
                      setGuideOpen(false);
                    }
                  }}
                  className="w-full rounded-xl bg-[#ffd166] py-2.5 text-sm font-extrabold text-[#14182b] shadow hover:brightness-105"
                >
                  ⚡ 지금 바로 앱 설치하기
                </button>
              )}

              {exportHtmlUrl && !isFileApp && !net.isMultiplayerUnavailable() && (
                <a
                  href={exportHtmlUrl}
                  download="GunEvolution.html"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#4cd964]/70 bg-[#162b22] py-2.5 text-xs font-extrabold text-[#86efac] transition hover:border-[#4cd964]"
                >
                  📥 단독 앱 파일(.html) 다운로드 (멀티 서버 자동 연결)
                </a>
              )}

              <div className="rounded-xl border border-[#2d3559] bg-[#0f1220] p-3">
                <div className="font-bold text-[#ffd166]">💻 PC (Chrome / Edge)</div>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-white/80">
                  <li>새 탭에서 게임 주소를 엽니다.</li>
                  <li>주소창 오른쪽의 <b>설치 아이콘(모니터+화살표)</b>을 클릭합니다.</li>
                  <li>
                    안 보이면 브라우저 메뉴(⋮) → <b>저장 및 공유 / 앱 → &apos;건 에볼루션&apos; 설치</b>를 누릅니다.
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-[#2d3559] bg-[#0f1220] p-3">
                <div className="font-bold text-[#4cd964]">🤖 안드로이드 (Chrome / 삼성 인터넷)</div>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-white/80">
                  <li>Chrome 또는 삼성 인터넷에서 게임 주소를 엽니다.</li>
                  <li>오른쪽 위 메뉴(⋮ 또는 ≡) → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누릅니다.</li>
                  <li>홈 화면에 생성된 아이콘으로 실행하면 풀스크린 앱으로 작동합니다.</li>
                </ol>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  isIOS
                    ? 'border-[#ffd166]/60 bg-[#1a2038]'
                    : 'border-[#2d3559] bg-[#0f1220]'
                }`}
              >
                <div className="font-bold text-[#7cc6ff]">
                  🍎 아이폰 / 아이패드 (Safari) {isIOS ? '· 현재 기기' : ''}
                </div>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-white/80">
                  <li>반드시 <b>Safari</b> 브라우저로 게임 주소를 엽니다.</li>
                  <li>하단(또는 상단) <b>공유 버튼(□↑)</b>을 누릅니다.</li>
                  <li>아래로 내려 <b>홈 화면에 추가</b> → 오른쪽 위 <b>추가</b>를 누릅니다.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-4 w-full rounded-xl border-2 border-[#3a4270] bg-[#1d2238] py-2.5 text-sm font-bold text-white hover:border-[#ffd166]"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
};

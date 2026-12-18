import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Home,
  MapPin,
  Wallet,
  X,
} from 'lucide-react';
import {
  CommuteConfig,
  DealMode,
  UserFinanceProfile,
  WorkplaceTarget,
} from '../types/housing';
import {calculateUserBudget, formatEok} from '../utils/finance';
import {buildRegionId, KOREA_REGIONS} from '../data/koreaRegions';

interface OnboardingModalProps {
  open: boolean;
  initialProfile: UserFinanceProfile;
  initialCommute: CommuteConfig;
  initialDealMode: DealMode;
  initialDistrictId: string;
  onComplete: (result: {
    profile: UserFinanceProfile;
    commute: CommuteConfig;
    dealMode: DealMode;
    districtId: string;
  }) => void;
  onSkip: () => void;
}

const WORKPLACE_QUICK_PRESETS: WorkplaceTarget[] = [
  {
    id: 'gangnam',
    label: '강남역',
    address: '서울특별시 강남구 역삼동 강남역',
    lat: 37.497942,
    lng: 127.027621,
  },
  {
    id: 'yeouido',
    label: '여의도역',
    address: '서울특별시 영등포구 여의도동 여의도역',
    lat: 37.521624,
    lng: 126.924191,
  },
  {
    id: 'gwanghwamun',
    label: '광화문역',
    address: '서울특별시 종로구 세종로 광화문역',
    lat: 37.571607,
    lng: 126.976524,
  },
  {
    id: 'pangyo',
    label: '판교역',
    address: '경기도 성남시 분당구 백현동 판교역',
    lat: 37.394761,
    lng: 127.111217,
  },
  {
    id: 'magok',
    label: '마곡나루역',
    address: '서울특별시 강서구 마곡동 마곡나루역',
    lat: 37.567336,
    lng: 126.829497,
  },
  {
    id: 'jamsil',
    label: '잠실역',
    address: '서울특별시 송파구 신천동 잠실역',
    lat: 37.513261,
    lng: 127.100133,
  },
];

const QUICK_REGIONS = [
  {id: '11::11440', label: '서울 마포구'},
  {id: '11::11710', label: '서울 송파구'},
  {id: '11::11200', label: '서울 성동구'},
  {id: '41::41135', label: '성남 분당구'},
  {id: '28::28185', label: '인천 연수구'},
  {id: '26::26350', label: '부산 해운대구'},
];

export function OnboardingModal({
  open,
  initialProfile,
  initialCommute,
  initialDealMode,
  initialDistrictId,
  onComplete,
  onSkip,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draftProfile, setDraftProfile] =
    useState<UserFinanceProfile>(initialProfile);
  const [draftCommute, setDraftCommute] =
    useState<CommuteConfig>(initialCommute);
  const [draftDealMode, setDraftDealMode] = useState<DealMode>(initialDealMode);
  const [draftDistrictId, setDraftDistrictId] =
    useState<string>(initialDistrictId);

  const previewBudget = useMemo(
    () => calculateUserBudget(draftProfile),
    [draftProfile]
  );

  if (!open) return null;

  const selectedSidoCode = draftDistrictId.split('::')[0] || '11';
  const selectedSido =
    KOREA_REGIONS.find((s) => s.code === selectedSidoCode) ?? KOREA_REGIONS[0];

  const handleFinish = () => {
    onComplete({
      profile: draftProfile,
      commute: draftCommute,
      dealMode: draftDealMode,
      districtId: draftDistrictId,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ZIPFIT 3단계 빠른 맞춤 설정"
    >
      <div className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] pb-safe sm:pb-0">
        {/* Top bar & Step Progress */}
        <div className="px-5 pt-4 pb-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <img
                src="/assets/aistudio/_________________b82f8036.png"
                alt="ZIPFIT 집핏"
                className="w-7 h-7 rounded-lg object-cover"
              />
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  10초 맞춤 조건 설정
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {step}/3단계 · 내 예산과 출퇴근에 맞는 단지만 골라드려요
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSkip}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>건너뛰기</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {([1, 2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStep(n)}
                className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                  n <= step
                    ? 'bg-blue-600 dark:bg-blue-500'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
                aria-label={`${n}단계로 이동`}
              />
            ))}
          </div>
        </div>

        {/* Step Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold">
                  1. 보유 현금과 연소득을 알려주세요
                </h3>
              </div>

              {/* Cash */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    보유 현금
                  </span>
                  <span className="text-base font-extrabold font-mono-num text-blue-600 dark:text-blue-400">
                    {formatEok(draftProfile.cashMan)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100000}
                  step={1000}
                  value={Math.min(100000, draftProfile.cashMan)}
                  onChange={(e) =>
                    setDraftProfile({
                      ...draftProfile,
                      cashMan: Number(e.target.value),
                    })
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    {val: 10000, label: '1억'},
                    {val: 20000, label: '2억'},
                    {val: 30000, label: '3억'},
                    {val: 50000, label: '5억'},
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() =>
                        setDraftProfile({...draftProfile, cashMan: p.val})
                      }
                      className={`py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        draftProfile.cashMan === p.val
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Annual Income */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    부부 합산 연소득 (세전)
                  </span>
                  <span className="text-base font-extrabold font-mono-num text-slate-900 dark:text-slate-100">
                    {formatEok(draftProfile.annualIncomeMan)}
                  </span>
                </div>
                <input
                  type="range"
                  min={2000}
                  max={40000}
                  step={500}
                  value={Math.min(40000, Math.max(2000, draftProfile.annualIncomeMan))}
                  onChange={(e) =>
                    setDraftProfile({
                      ...draftProfile,
                      annualIncomeMan: Number(e.target.value),
                    })
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    {val: 6000, label: '6천만'},
                    {val: 9000, label: '9천만'},
                    {val: 12000, label: '1.2억'},
                    {val: 18000, label: '1.8억'},
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() =>
                        setDraftProfile({
                          ...draftProfile,
                          annualIncomeMan: p.val,
                        })
                      }
                      className={`py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        draftProfile.annualIncomeMan === p.val
                          ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    생애최초 주택구입자
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    LTV 80% 및 취득세 감면 기준 적용
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draftProfile.isFirstTimeBuyer}
                  onChange={(e) =>
                    setDraftProfile({
                      ...draftProfile,
                      isFirstTimeBuyer: e.target.checked,
                      ltvLimitPct: e.target.checked ? 80 : 70,
                    })
                  }
                  className="w-5 h-5 rounded text-blue-600 cursor-pointer"
                />
              </label>

              {/* Real-time Budget Preview */}
              <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-700 p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70 text-center tabular-nums">
                <div className="pr-2">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    예상 매매 가능 상한
                  </div>
                  <div className="text-base font-extrabold text-blue-700 dark:text-blue-300 mt-0.5">
                    {formatEok(previewBudget.maxBuyPriceMan, true)}
                  </div>
                </div>
                <div className="pl-2">
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    예상 전세 가능 상한
                  </div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {formatEok(previewBudget.maxJeonseDepositMan, true)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold">
                  2. 출퇴근 기준 직장과 관심 지역을 고르세요
                </h3>
              </div>

              {/* Workplace 1 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    내 직장 기준역 (선택)
                  </span>
                  {draftCommute.workplace1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftCommute({...draftCommute, workplace1: null})
                      }
                      className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      선택 해제
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WORKPLACE_QUICK_PRESETS.map((wp) => {
                    const active = draftCommute.workplace1?.id === wp.id;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() =>
                          setDraftCommute({...draftCommute, workplace1: wp})
                        }
                        className={`py-2.5 px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {wp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Workplace 2 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    배우자 직장 (맞벌이)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftCommute.enablePartner}
                      onChange={(e) =>
                        setDraftCommute({
                          ...draftCommute,
                          enablePartner: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                    />
                    맞벌이 포함
                  </label>
                </div>
                {draftCommute.enablePartner && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {WORKPLACE_QUICK_PRESETS.map((wp) => {
                      const active = draftCommute.workplace2?.id === wp.id;
                      return (
                        <button
                          key={`wp2-${wp.id}`}
                          type="button"
                          onClick={() =>
                            setDraftCommute({...draftCommute, workplace2: wp})
                          }
                          className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {wp.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Starting Region */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>탐색 시작 지역</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_REGIONS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setDraftDistrictId(r.id)}
                      className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        draftDistrictId === r.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    aria-label="시·도 선택"
                    value={selectedSido.code}
                    onChange={(e) => {
                      const nextSido = KOREA_REGIONS.find(
                        (s) => s.code === e.target.value
                      );
                      if (nextSido) {
                        setDraftDistrictId(
                          buildRegionId(
                            nextSido.code,
                            nextSido.defaultSigunguCode
                          )
                        );
                      }
                    }}
                    className="px-2.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {KOREA_REGIONS.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="시·군·구 선택"
                    value={draftDistrictId.split('::')[1] || 'ALL'}
                    onChange={(e) =>
                      setDraftDistrictId(
                        buildRegionId(selectedSido.code, e.target.value)
                      )
                    }
                    className="px-2.5 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="ALL">{selectedSido.shortName} 전체</option>
                    {selectedSido.sigungu.map((sg) => (
                      <option key={sg.code} value={sg.code}>
                        {sg.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
                <Home className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold">
                  3. 어떤 거래 유형을 중심으로 보시겠어요?
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      id: 'both',
                      title: '매매 + 전세 함께',
                      desc: '매매가·전세가와 전세가율을 한눈에 비교',
                    },
                    {
                      id: 'buy',
                      title: '내 집 마련 (매매)',
                      desc: '주담대·DSR·월 원리금 기준 탐색',
                    },
                    {
                      id: 'jeonse',
                      title: '전세 안전 탐색',
                      desc: '전세 보증금 한도·HUG 안전도 중심',
                    },
                    {
                      id: 'presale',
                      title: '신규 분양 · 청약',
                      desc: '전국 주요 분양 단지 일정·분양가 확인',
                    },
                  ] as const
                ).map((opt) => {
                  const active = draftDealMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftDealMode(opt.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-600 dark:border-blue-400 ring-1 ring-blue-600 dark:ring-blue-400'
                          : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Final Summary Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2 text-xs tabular-nums">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  설정 요약
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>자금 조건</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    현금 {formatEok(draftProfile.cashMan)} · 연소득{' '}
                    {formatEok(draftProfile.annualIncomeMan)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>가능 예산 상한</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    매매 {formatEok(previewBudget.maxBuyPriceMan, true)} / 전세{' '}
                    {formatEok(previewBudget.maxJeonseDepositMan, true)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>출퇴근 기준</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {[
                      draftCommute.workplace1?.label,
                      draftCommute.enablePartner
                        ? draftCommute.workplace2?.label
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '지도에서 나중에 설정'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>이전</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[44px] px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              나중에 설정하기
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span>다음 단계</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>맞춤 지도 바로 보기</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

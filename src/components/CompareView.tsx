import {ArrowLeft, CheckCircle2, Trash2} from 'lucide-react';
import {
  ApartmentComplex,
  BudgetResult,
  ChecklistState,
  CommuteConfig,
  ComplexOverride,
  UserFinanceProfile,
} from '../types/housing';
import {
  evaluateComplexAffordability,
  formatEok,
  formatMonthlyMan,
} from '../utils/finance';
import {evaluateComplexRisk} from '../utils/risk';
import {estimateTransitMinutes} from '../utils/commute';

interface CompareViewProps {
  comparedComplexes: ApartmentComplex[];
  profile: UserFinanceProfile;
  budget: BudgetResult;
  commute: CommuteConfig;
  overrides: Record<string, ComplexOverride>;
  checklists: Record<string, ChecklistState>;
  onRemoveCompare: (complexId: string) => void;
  onSelectComplexOnMap: (complexId: string) => void;
  onGoToMap: () => void;
}

export function CompareView({
  comparedComplexes,
  profile,
  budget,
  commute,
  overrides,
  checklists,
  onRemoveCompare,
  onSelectComplexOnMap,
  onGoToMap,
}: CompareViewProps) {
  if (comparedComplexes.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <h1 className="text-lg font-bold text-slate-900">
            비교함에 담긴 단지가 없습니다
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            탐색 지도에서 관심 있는 단지를 선택하고 <strong>비교함 담기</strong>를 누르면 최대 4개 단지의 매매·전세 월 주거비, 안전도, 맞벌이 통근 시간을 한 표로 비교할 수 있습니다.
          </p>
          <button
            type="button"
            onClick={onGoToMap}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            탐색 지도로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              최종 후보 단지 비교 리포트 ({comparedComplexes.length}/4)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              자금 부담(A), 전세/매매 안전도(B), 맞벌이 출퇴근(C), 직접 기록한 임장 메모를 한눈에 비교합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToMap}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            지도에서 더 찾기
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="py-3.5 px-4 text-xs font-semibold text-slate-500 w-44">
                  비교 항목
                </th>
                {comparedComplexes.map((c) => (
                  <th key={c.id} className="py-3.5 px-4 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onSelectComplexOnMap(c.id)}
                          className="text-sm font-bold text-slate-900 hover:text-blue-600 text-left cursor-pointer"
                        >
                          {c.name}
                        </button>
                        <div className="text-xs font-normal text-slate-500 mt-0.5">
                          {c.areaPyeong}평형 · {c.builtYear}년식 · {c.households.toLocaleString('ko-KR')}세대
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveCompare(c.id)}
                        aria-label={`${c.name} 비교에서 제거`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  매매가 / 예산 적합
                </td>
                {comparedComplexes.map((c) => {
                  const a = evaluateComplexAffordability(
                    c,
                    profile,
                    budget,
                    overrides[c.id]
                  );
                  return (
                    <td key={c.id} className="py-3 px-4 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {formatEok(a.effectiveSaleMan)}
                      </div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          a.buyFitsBudget ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {a.buyFitsBudget
                          ? '매매 예산 내'
                          : `${formatEok(a.buyShortfallMan, true)} 초과`}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  전세가 / 예산 적합
                </td>
                {comparedComplexes.map((c) => {
                  const a = evaluateComplexAffordability(
                    c,
                    profile,
                    budget,
                    overrides[c.id]
                  );
                  return (
                    <td key={c.id} className="py-3 px-4 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {formatEok(a.effectiveJeonseMan)}
                      </div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          a.jeonseFitsBudget
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }`}
                      >
                        {a.jeonseFitsBudget
                          ? '전세 예산 내'
                          : `${formatEok(a.jeonseShortfallMan, true)} 초과`}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  월 실주거비 (대출+관리비)
                </td>
                {comparedComplexes.map((c) => {
                  const a = evaluateComplexAffordability(
                    c,
                    profile,
                    budget,
                    overrides[c.id]
                  );
                  return (
                    <td key={c.id} className="py-3 px-4 tabular-nums space-y-1">
                      <div>
                        매매:{' '}
                        <strong className="text-blue-600">
                          {formatMonthlyMan(a.buyMonthlyTotalMan)}
                        </strong>
                        <div className="text-[11px] text-slate-500">
                          첫 달 이자 {formatMonthlyMan(a.buyMonthlyInterestMan)} (연{' '}
                          {profile.mortgageRate.toFixed(2)}%)
                        </div>
                      </div>
                      <div>
                        전세:{' '}
                        <strong className="text-emerald-700">
                          {formatMonthlyMan(a.jeonseMonthlyTotalMan)}
                        </strong>
                        <div className="text-[11px] text-slate-500">
                          월 이자 {formatMonthlyMan(a.jeonseMonthlyInterestMan)} (연{' '}
                          {profile.jeonseRate.toFixed(2)}%)
                        </div>
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  안전도 진단 & 전세가율
                </td>
                {comparedComplexes.map((c) => {
                  const r = evaluateComplexRisk(c, overrides[c.id]);
                  return (
                    <td key={c.id} className="py-3 px-4 tabular-nums">
                      <div
                        className={`font-bold ${
                          r.level === 'safe'
                            ? 'text-emerald-700'
                            : r.level === 'caution'
                            ? 'text-amber-700'
                            : 'text-red-600'
                        }`}
                      >
                        {r.levelLabel} ({r.score}점)
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        전세가율 {r.jeonseRatioPct}% · 보증보험{' '}
                        {r.isHugEligible ? '가능권' : '주의'}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  출퇴근 예상 시간
                </td>
                {comparedComplexes.map((c) => {
                  const m1 = commute.workplace1
                    ? estimateTransitMinutes(
                        {lat: c.lat, lng: c.lng},
                        {
                          lat: commute.workplace1.lat,
                          lng: commute.workplace1.lng,
                        }
                      )
                    : null;
                  const m2 =
                    commute.enablePartner && commute.workplace2
                      ? estimateTransitMinutes(
                          {lat: c.lat, lng: c.lng},
                          {
                            lat: commute.workplace2.lat,
                            lng: commute.workplace2.lng,
                          }
                        )
                      : null;
                  return (
                    <td key={c.id} className="py-3 px-4 tabular-nums space-y-0.5">
                      {m1 !== null ? (
                        <div>
                          직장1 ({commute.workplace1?.label}):{' '}
                          <strong>{m1}분</strong>
                        </div>
                      ) : (
                        <div className="text-slate-400">직장1 미설정</div>
                      )}
                      {m2 !== null && (
                        <div>
                          직장2 ({commute.workplace2?.label}):{' '}
                          <strong>{m2}분</strong>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3 px-4 font-semibold text-slate-700">
                  임장 체크 & 메모
                </td>
                {comparedComplexes.map((c) => {
                  const ck = checklists[c.id];
                  const checkedCount = ck
                    ? [
                        ck.sunlight,
                        ck.noise,
                        ck.parking,
                        ck.slope,
                        ck.schoolAndTransit,
                      ].filter(Boolean).length
                    : 0;
                  return (
                    <td key={c.id} className="py-3 px-4 align-top space-y-1">
                      <div className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                        체크 {checkedCount}/5개
                      </div>
                      <p className="text-slate-500 leading-relaxed">
                        {ck?.memo ? ck.memo : '작성된 메모 없음'}
                      </p>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

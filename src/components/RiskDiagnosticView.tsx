import {useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {RiskDiagnosticInput} from '../types/housing';
import {formatEok} from '../utils/finance';
import {evaluatePropertyRisk} from '../utils/risk';

export function RiskDiagnosticView() {
  const [input, setInput] = useState<RiskDiagnosticInput>({
    salePriceMan: 85000,
    jeonseDepositMan: 56000,
    priorMortgageMan: 5000,
    officialPriceMan: 59500,
    builtYear: 2016,
    parkingPerUnit: 1.2,
    twoYearSupplyPct: 0.7,
    propertyType: 'apartment',
  });

  const result = evaluatePropertyRisk(input);

  const updateNum = (
    key: keyof Omit<RiskDiagnosticInput, 'propertyType'>,
    val: number
  ) => {
    setInput((prev) => ({...prev, [key]: Math.max(0, val)}));
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 transition-colors">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            전세·매매 리스크 정밀진단기
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            계약하려는 매물(아파트·오피스텔·빌라)의 시세, 공시가격, 보증금, 등기부 선순위 근저당을 입력하면 HUG 보증보험 가입 가능성과 역전세·깡통전세 위험도를 즉시 판별합니다.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Input Form */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <FileSearch className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              매물 및 등기부 정보 입력
            </h2>

            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                주택 유형
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    {id: 'apartment', label: '아파트'},
                    {id: 'officetel', label: '오피스텔'},
                    {id: 'villa', label: '빌라·다세대'},
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setInput((prev) => ({...prev, propertyType: t.id}))
                    }
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      input.propertyType === t.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  매매 시세 (만원)
                </span>
                <input
                  type="number"
                  step={500}
                  value={input.salePriceMan}
                  onChange={(e) =>
                    updateNum('salePriceMan', Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  공동주택 공시가격 (만원)
                </span>
                <input
                  type="number"
                  step={500}
                  value={input.officialPriceMan ?? 0}
                  onChange={(e) =>
                    updateNum('officialPriceMan', Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  전세 보증금 (만원)
                </span>
                <input
                  type="number"
                  step={500}
                  value={input.jeonseDepositMan}
                  onChange={(e) =>
                    updateNum('jeonseDepositMan', Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  선순위 채권최고액 (만원)
                </span>
                <input
                  type="number"
                  step={500}
                  value={input.priorMortgageMan}
                  onChange={(e) =>
                    updateNum('priorMortgageMan', Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  준공연도
                </span>
                <input
                  type="number"
                  min={1975}
                  max={2026}
                  value={input.builtYear}
                  onChange={(e) =>
                    updateNum('builtYear', Number(e.target.value) || 2015)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  세대당 주차
                </span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={3}
                  value={input.parkingPerUnit}
                  onChange={(e) =>
                    updateNum('parkingPerUnit', Number(e.target.value) || 1)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  2년 입주물량(%)
                </span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={5}
                  value={input.twoYearSupplyPct}
                  onChange={(e) =>
                    updateNum('twoYearSupplyPct', Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>
            </div>
          </section>

          {/* Output Report */}
          <section className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {result.level === 'safe' ? (
                    <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                  ) : result.level === 'caution' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400" />
                  )}
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">종합 안전도 진단</div>
                    <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {result.levelLabel} 등급 · {result.score}점 / 100점
                    </div>
                  </div>
                </div>

                <div className="text-right tabular-nums">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    HUG 보증보험 126% 기준 한도
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {formatEok(result.hugLimitMan)}
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700">
                {result.summary}
              </p>

              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">단순 전세가율</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                    {result.jeonseRatioPct}%
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">선순위 합산 비율</div>
                  <div
                    className={`text-lg font-bold tabular-nums mt-0.5 ${
                      result.seniorPlusDepositRatioPct >= 80
                        ? 'text-red-600 dark:text-red-400'
                        : result.seniorPlusDepositRatioPct >= 70
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {result.seniorPlusDepositRatioPct}%
                  </div>
                </div>
                <div className="p-3 border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/40 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">보증보험 가입여력</div>
                  <div
                    className={`text-sm font-bold mt-1.5 ${
                      result.isHugEligible
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {result.isHugEligible ? '가입 가능권' : '한도 초과 위험'}
                  </div>
                </div>
              </div>
            </div>

            {/* Detailed Checks */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {result.checks.map((item) => (
                <div key={item.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      {item.level === 'safe' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : item.level === 'caution' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                      )}
                      <span>{item.label}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 pl-6">{item.detail}</p>
                  </div>
                  <span className="text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                    {item.valueText}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

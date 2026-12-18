import {
  ApartmentComplex,
  ComplexOverride,
  RiskCheckItem,
  RiskDiagnosticInput,
  RiskDiagnosticResult,
  SafetyLevel,
} from '../types/housing';

export function evaluatePropertyRisk(
  input: RiskDiagnosticInput
): RiskDiagnosticResult {
  const sale = Math.max(1, input.salePriceMan);
  const deposit = Math.max(0, input.jeonseDepositMan);
  const prior = Math.max(0, input.priorMortgageMan);

  const jeonseRatioPct = Math.round((deposit / sale) * 1000) / 10;
  const seniorPlusDepositRatioPct =
    Math.round(((deposit + prior) / sale) * 1000) / 10;

  // HUG 전세보증보험 가입 기준: 공시가격 × 126% (공시가격 미입력 시 시세의 약 70% 적용 -> 약 88.2%)
  const estimatedOfficialPriceMan =
    input.officialPriceMan && input.officialPriceMan > 0
      ? input.officialPriceMan
      : Math.round(sale * 0.7);
  const hugLimitMan = Math.round(estimatedOfficialPriceMan * 1.26);
  const isHugEligible = deposit + prior <= hugLimitMan && prior <= sale * 0.6;

  const checks: RiskCheckItem[] = [];
  let penalty = 0;

  // 1. 전세가율 & 선순위 채권 합산 리스크
  let ratioLevel: SafetyLevel = 'safe';
  let ratioDetail = '전세가율이 안정 구간으로 보증금 미반환 및 깡통전세 위험이 낮습니다.';
  if (seniorPlusDepositRatioPct >= 80) {
    ratioLevel = 'danger';
    penalty += 38;
    ratioDetail =
      '선순위 채권과 보증금 합계가 시세의 80%를 넘어 경매 낙찰 시 보증금 손실 위험이 큽니다.';
  } else if (seniorPlusDepositRatioPct >= 70) {
    ratioLevel = 'caution';
    penalty += 18;
    ratioDetail =
      '전세가율 또는 선순위 포함 비율이 70% 이상입니다. 시세 하락 시 역전세 주의가 필요합니다.';
  }
  checks.push({
    id: 'ratio',
    label: '선순위 포함 전세가율',
    valueText: `${seniorPlusDepositRatioPct}%`,
    level: ratioLevel,
    detail: ratioDetail,
  });

  // 2. HUG 보증보험 126% 룰
  let hugLevel: SafetyLevel = 'safe';
  let hugDetail = `보증보험 가입 추정 한도(${Math.round(hugLimitMan / 1000) / 10}억) 이내로 안전장치를 확보할 수 있습니다.`;
  if (!isHugEligible) {
    hugLevel = 'danger';
    penalty += 30;
    hugDetail =
      '보증금+선순위 합계가 공시가 126% 한도를 초과하거나 선순위가 과다해 보증보험 가입이 거절될 수 있습니다.';
  } else if (deposit + prior > hugLimitMan * 0.9) {
    hugLevel = 'caution';
    penalty += 10;
    hugDetail =
      '보증보험 한도(공시가 126%)에 근접했습니다. 계약 전 등기부등본과 공시가격 확인이 필수입니다.';
  }
  checks.push({
    id: 'hug',
    label: '보증보험(126%) 여력',
    valueText: isHugEligible ? '가입 가능권' : '한도 초과 위험',
    level: hugLevel,
    detail: hugDetail,
  });

  // 3. 주변 2년 입주 물량(공급/역전세)
  let supplyLevel: SafetyLevel = 'safe';
  let supplyDetail = '향후 2년 내 인접 지역 신규 입주 물량이 적정 수준으로 전세가 급락 위험이 적습니다.';
  if (input.twoYearSupplyPct >= 1.5) {
    supplyLevel = 'danger';
    penalty += 20;
    supplyDetail =
      '대규모 입주 물량 예정으로 단기 역전세 및 전세가 하방 압력이 강할 수 있습니다.';
  } else if (input.twoYearSupplyPct >= 0.8) {
    supplyLevel = 'caution';
    penalty += 10;
    supplyDetail =
      '인근 입주 물량이 다소 높은 편입니다. 만기 시점 전세 시세 변동을 고려해야 합니다.';
  }
  checks.push({
    id: 'supply',
    label: '향후 2년 공급 압력',
    valueText: `${input.twoYearSupplyPct.toFixed(1)}%`,
    level: supplyLevel,
    detail: supplyDetail,
  });

  // 4. 단지 노후도 및 주차/유형 컨디션
  const currentYear = new Date().getFullYear();
  const hasVerifiedBuiltYear =
    input.isBuiltYearVerified !== false &&
    Number.isFinite(input.builtYear) &&
    input.builtYear > 1900;
  const hasVerifiedParking =
    input.isParkingVerified !== false &&
    Number.isFinite(input.parkingPerUnit) &&
    input.parkingPerUnit > 0;

  let condLevel: SafetyLevel = 'safe';
  let condValueText = '실데이터 미확인';
  let condDetail =
    '국토부 공동주택 기본정보 미연동 단지로 준공연도·주차대수는 현장 임장 또는 건축물대장에서 확인해 주세요.';

  if (input.propertyType !== 'apartment' && seniorPlusDepositRatioPct >= 70) {
    condLevel = 'danger';
    penalty += 15;
    condDetail =
      '빌라·오피스텔은 아파트 대비 시세 파악이 불투명해 보증금 안전마진을 더욱 보수적으로 잡아야 합니다.';
    if (hasVerifiedBuiltYear && hasVerifiedParking) {
      condValueText = `${input.builtYear}년 · ${input.parkingPerUnit.toFixed(1)}대`;
    } else if (hasVerifiedBuiltYear) {
      condValueText = `${input.builtYear}년 · 주차 미확인`;
    }
  } else if (hasVerifiedBuiltYear && hasVerifiedParking) {
    const isFutureMoveIn = input.builtYear > currentYear;
    const age = Math.max(0, currentYear - input.builtYear);
    condValueText = isFutureMoveIn
      ? `${input.builtYear}년 예정 · ${input.parkingPerUnit.toFixed(1)}대`
      : `${input.builtYear}년 · ${input.parkingPerUnit.toFixed(1)}대`;
    if (isFutureMoveIn) {
      if (input.parkingPerUnit < 0.9) {
        condLevel = 'caution';
        penalty += 8;
        condDetail = `${input.builtYear}년 입주 예정이나 세대당 주차(${input.parkingPerUnit.toFixed(2)}대)가 넉넉하지 않아 주차 여건 확인이 필요합니다.`;
      } else {
        condDetail = `${input.builtYear}년 입주 예정 신축, 세대당 주차 ${input.parkingPerUnit.toFixed(2)}대 기준입니다.`;
      }
    } else if (age >= 25 || input.parkingPerUnit < 0.9) {
      condLevel = 'caution';
      penalty += 8;
      condDetail = `준공 ${age}년차 구축이거나 주차(${input.parkingPerUnit.toFixed(2)}대)가 넉넉하지 않아 임장 시 배관·주차 확인이 필요합니다.`;
    } else {
      condDetail = `준공 ${age}년차, 세대당 주차 ${input.parkingPerUnit.toFixed(2)}대로 거주 편의가 양호합니다.`;
    }
  } else if (hasVerifiedBuiltYear) {
    const isFutureMoveIn = input.builtYear > currentYear;
    const age = Math.max(0, currentYear - input.builtYear);
    condValueText = isFutureMoveIn
      ? `${input.builtYear}년 예정 · 주차 미확인`
      : `${input.builtYear}년 · 주차 미확인`;
    if (!isFutureMoveIn && age >= 25) {
      condLevel = 'caution';
      penalty += 8;
      condDetail = `준공 ${age}년차 구축입니다. 주차대수는 미연동 상태이므로 현장 임장 시 배관·주차 여건을 함께 확인해 주세요.`;
    } else {
      condDetail = isFutureMoveIn
        ? `${input.builtYear}년 입주 예정 단지입니다. 세대당 주차대수는 입주자모집공고에서 확인해 주세요.`
        : `준공 ${age}년차 단지입니다. 세대당 주차대수는 미연동 상태이므로 현장 임장 시 확인해 주세요.`;
    }
  } else if (hasVerifiedParking) {
    condValueText = `연식 미확인 · ${input.parkingPerUnit.toFixed(1)}대`;
    if (input.parkingPerUnit < 0.9) {
      condLevel = 'caution';
      penalty += 8;
      condDetail = `세대당 주차(${input.parkingPerUnit.toFixed(2)}대)가 넉넉하지 않아 임장 시 주차 여건 확인이 필요합니다.`;
    } else {
      condDetail = `세대당 주차 ${input.parkingPerUnit.toFixed(2)}대이며, 준공연도는 건축물대장에서 확인해 주세요.`;
    }
  }

  checks.push({
    id: 'condition',
    label: '주거·물리적 컨디션',
    valueText: condValueText,
    level: condLevel,
    detail: condDetail,
  });

  const score = Math.max(10, Math.min(98, 96 - penalty));
  let level: SafetyLevel = 'safe';
  let levelLabel = '안심';
  let summary =
    '전세가율과 공급 물량 지표가 안정적입니다. 등기부상 특이사항만 확인하면 실거주·전세 모두 양호한 조건입니다.';

  if (score < 60 || checks.some((c) => c.level === 'danger')) {
    if (score < 55 || checks.filter((c) => c.level === 'danger').length >= 2) {
      level = 'danger';
      levelLabel = '위험';
      summary =
        '보증금 미반환 또는 역전세 리스크가 높게 감지되었습니다. 보증금을 낮추거나 선순위 말소 조건 없이는 계약을 권장하지 않습니다.';
    } else {
      level = 'caution';
      levelLabel = '주의';
      summary =
        '전반적인 거주 여건은 검토 가능하나 1개 이상의 리스크 경고가 있습니다. 특약 및 보증보험 가능 여부를 반드시 먼저 확인하세요.';
    }
  } else if (score < 80) {
    level = 'caution';
    levelLabel = '주의';
    summary =
      '큰 결함은 없으나 입주 물량이나 노후도, 전세가율 중 일부 항목에서 보수적인 확인이 필요합니다.';
  }

  return {
    score,
    level,
    levelLabel,
    jeonseRatioPct,
    seniorPlusDepositRatioPct,
    hugLimitMan,
    isHugEligible,
    checks,
    summary,
  };
}

export function evaluateComplexRisk(
  complex: ApartmentComplex,
  override?: ComplexOverride
): RiskDiagnosticResult {
  return evaluatePropertyRisk({
    salePriceMan: override?.salePriceMan ?? complex.salePriceMan,
    jeonseDepositMan: override?.jeonsePriceMan ?? complex.jeonsePriceMan,
    priorMortgageMan: override?.priorMortgageMan ?? complex.priorMortgageMan,
    builtYear: complex.builtYear,
    parkingPerUnit: complex.parkingPerUnit,
    twoYearSupplyPct: complex.twoYearSupplyPct,
    propertyType: 'apartment',
    isBuiltYearVerified:
      complex.isBuiltYearVerified ?? complex.builtYear > 1900,
    isParkingVerified:
      complex.isParkingVerified ?? complex.parkingPerUnit > 0,
  });
}

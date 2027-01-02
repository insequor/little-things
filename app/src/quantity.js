import configureMeasurements from 'convert-units';
import allMeasures from 'convert-units/definitions/all';

const convertUnits = configureMeasurements(allMeasures);

export function quantityMeasures() {
  return convertUnits().measures();
}

export function quantityUnits(measure) {
  if (!quantityMeasures().includes(measure)) return [];
  return convertUnits().list(measure).map((unit) => ({
    abbr: unit.abbr,
    name: unit.plural,
  }));
}

export function isQuantityUnit(measure, unit) {
  return quantityUnits(measure).some((candidate) => candidate.abbr === unit);
}

export function describeQuantityUnit(unit) {
  try {
    return convertUnits().describe(unit);
  } catch {
    return undefined;
  }
}

export function quantityUnitLabel(unit) {
  return describeQuantityUnit(unit)?.singular || unit;
}

export function formatQuantity(value) {
  if (!value || typeof value !== 'object') return String(value);
  if (!Number.isFinite(value.value) || typeof value.unit !== 'string') return 'Invalid quantity';
  const description = describeQuantityUnit(value.unit);
  const unitLabel = description
    ? (value.value === 1 ? description.singular : description.plural)
    : value.unit;
  return `${value.value} ${unitLabel}`;
}

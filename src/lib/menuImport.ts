import type { MenuCategory, MenuItem } from '@/types/pos';

type ImportedVariant = NonNullable<MenuItem['variants']>[number];
type ImportedVegType = MenuItem['vegType'];

export interface ParsedImportRow {
  rowNumber: number;
  name: string;
  categoryName: string;
  action: 'CREATE' | 'UPDATE' | 'ERROR';
  summaryPrice: string;
  error?: string;
  item?: MenuItem;
}

export interface MenuImportParseResult {
  rows: ParsedImportRow[];
  sheetName: string;
}

function makeSlugId(prefix: string, text: string): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return `${prefix}-${clean || 'item'}`;
}

function normalizeHeaderKey(k: string): string {
  return k
    .trim()
    .toLowerCase()
    .replace(/[()₹/]/g, ' ')
    .replace(/[\s_-]+/g, ' ')
    .trim();
}

function getField(record: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    if (record[alias] !== undefined && record[alias] !== '') {
      return record[alias];
    }
  }
  return '';
}

function normalizeHeaderRecord(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    out[normalizeHeaderKey(k)] = String(v ?? '').trim();
  }
  return out;
}

function parseBool(value: string, defaultValue: boolean): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return defaultValue;
  if (['yes', 'true', '1', 'y', 'available', 'pinned'].includes(v)) return true;
  if (['no', 'false', '0', 'n', 'unavailable'].includes(v)) return false;
  return defaultValue;
}

function parseVegType(value: string): ImportedVegType {
  const v = value.trim().toLowerCase();
  if (v.includes('non') || v === 'chicken' || v === 'meat' || v === 'nv') {
    return 'NON_VEG';
  }
  return 'VEG';
}

function formatVariantLabel(rawHeader: string): string {
  const withoutSuffix = rawHeader
    .trim()
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/[\s_-]*(price|rate)$/i, '')
    .trim();
  if (!withoutSuffix) return 'Regular';
  return withoutSuffix.charAt(0).toUpperCase() + withoutSuffix.slice(1);
}

function isCustomVariantPriceColumn(rawHeader: string): boolean {
  const norm = normalizeHeaderKey(rawHeader);
  if (
    [
      'price',
      'price inr',
      'price rs',
      'rate',
      'unit price',
      'direct price',
      'base price',
    ].includes(norm)
  ) {
    return false;
  }
  return /^.+\s+(price|rate)$/.test(norm);
}

function parseLegacyVariants(rawVariants: string): { variants: ImportedVariant[]; error?: string } {
  const parts = rawVariants
    .split(/[|;]/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return { variants: [], error: 'Variants column is empty (use e.g. Half:180 | Full:280)' };
  }

  const variants: ImportedVariant[] = [];
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    const [labelRaw, priceRaw] = seg.split(/[:=]/).map((s) => s.trim());
    const priceRupees = Number(priceRaw);
    if (!labelRaw || priceRaw === undefined || Number.isNaN(priceRupees) || priceRupees < 0) {
      return {
        variants: [],
        error: `Invalid variant "${seg}" (use Label:Price e.g. Half:180)`,
      };
    }
    variants.push({
      id: `var-imp-${i}-${makeSlugId('v', labelRaw)}`,
      name: labelRaw,
      pricePaise: Math.round(priceRupees * 100),
      isDefault: i === parts.length - 1,
    });
  }

  return { variants };
}

/**
 * Parses CSV, XLSX, or XLS menu spreadsheets client-side via lazy-loaded SheetJS.
 * Supports both simple single `Price`, flexible `<Size> Price` columns (Half Price,
 * Quarter Price, Regular Price, Large Price, 500g Price, etc.), and legacy `variants`.
 */
export async function parseMenuSpreadsheet(
  buffer: ArrayBuffer,
  existingCategories: MenuCategory[],
  existingItems: MenuItem[],
): Promise<MenuImportParseResult> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0] ?? 'Menu';
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return { rows: [], sheetName };
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const rows: ParsedImportRow[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rowNumber = i + 2;
    const rawObj = rawRows[i];
    const rec = normalizeHeaderRecord(rawObj);

    const name = getField(rec, ['item name', 'name', 'item', 'dish', 'dish name']);
    const rawCat =
      getField(rec, ['category', 'category name', 'section']) || existingCategories[0]?.name || 'Main course';
    const rawMode = getField(rec, ['pricing mode', 'mode', 'pricing model']).toUpperCase();
    const rawVariants = getField(rec, ['variants', 'variant', 'portions']);
    const rawPrice = getField(rec, ['price', 'price inr', 'price rs', 'direct price', 'unit price', 'rate']);
    const rawVeg = getField(rec, ['veg non veg', 'veg type', 'veg', 'diet', 'type']);
    const rawFav = getField(rec, ['favourite', 'favorite', 'fav']);
    const rawAvail = getField(rec, ['available', 'availability', 'in stock']);
    const description = getField(rec, ['description', 'desc', 'notes']);

    const customSizeEntries = Object.entries(rawObj)
      .filter(([colHeader, cellVal]) => isCustomVariantPriceColumn(colHeader) && String(cellVal ?? '').trim() !== '')
      .map(([colHeader, cellVal]) => ({
        label: formatVariantLabel(colHeader),
        rawVal: String(cellVal ?? '').trim(),
      }));

    if (!name && !rawPrice && !rawVariants && customSizeEntries.length === 0) continue;

    if (!name) {
      rows.push({
        rowNumber,
        name: '(Unnamed item)',
        categoryName: rawCat,
        action: 'ERROR',
        summaryPrice: '—',
        error: 'Missing required "Item Name" column value.',
      });
      continue;
    }

    const matchedCat = existingCategories.find(
      (c) => c.name.toLowerCase() === rawCat.toLowerCase(),
    );
    const categoryId = matchedCat?.id ?? makeSlugId('cat', rawCat);
    const categoryName = matchedCat?.name ?? rawCat;
    const existing = existingItems.find((m) => m.name.toLowerCase() === name.toLowerCase());

    let pricingMode: MenuItem['pricingMode'] = 'DIRECT';
    let directPricePaise: number | undefined;
    let variants: ImportedVariant[] | undefined;
    let summaryPrice = '';

    if (customSizeEntries.length > 0 && rawMode !== 'DIRECT') {
      const builtVariants: ImportedVariant[] = [];
      let sizeErr: string | null = null;

      for (let idx = 0; idx < customSizeEntries.length; idx++) {
        const entry = customSizeEntries[idx];
        const rupees = Number(entry.rawVal);
        if (Number.isNaN(rupees) || rupees < 0) {
          sizeErr = `${entry.label} price "${entry.rawVal}" must be ≥ 0.`;
          break;
        }
        builtVariants.push({
          id: `var-imp-${idx}-${makeSlugId('v', entry.label)}`,
          name: entry.label,
          pricePaise: Math.round(rupees * 100),
          isDefault: idx === customSizeEntries.length - 1,
        });
      }

      if (sizeErr) {
        rows.push({
          rowNumber,
          name,
          categoryName,
          action: 'ERROR',
          summaryPrice: customSizeEntries.map((e) => `${e.label} ${e.rawVal}`).join(' · '),
          error: sizeErr,
        });
        continue;
      }

      pricingMode = 'VARIANTS';
      variants = builtVariants;
      summaryPrice = variants
        .map((v) => `${v.name} ₹${Math.round(v.pricePaise / 100)}`)
        .join(' · ');
    } else if (rawMode === 'VARIANTS' || (!!rawVariants && rawMode !== 'DIRECT')) {
      const parsed = parseLegacyVariants(rawVariants);
      if (parsed.error) {
        rows.push({
          rowNumber,
          name,
          categoryName,
          action: 'ERROR',
          summaryPrice: rawVariants || '—',
          error: parsed.error,
        });
        continue;
      }
      pricingMode = 'VARIANTS';
      variants = parsed.variants;
      summaryPrice = variants
        .map((v) => `${v.name} ₹${Math.round(v.pricePaise / 100)}`)
        .join(' · ');
    } else {
      const priceRupees = Number(rawPrice);
      if (!rawPrice || Number.isNaN(priceRupees) || priceRupees < 0) {
        rows.push({
          rowNumber,
          name,
          categoryName,
          action: 'ERROR',
          summaryPrice: rawPrice || '—',
          error: 'Fill "Price" or any portion price column (e.g. "Half Price") ≥ 0.',
        });
        continue;
      }
      directPricePaise = Math.round(priceRupees * 100);
      summaryPrice = `Direct · ₹${Number.isInteger(priceRupees) ? priceRupees : priceRupees.toFixed(2)}`;
    }

    const vegType = rawVeg ? parseVegType(rawVeg) : existing?.vegType ?? 'VEG';
    const isFavourite = rawFav ? parseBool(rawFav, false) : existing?.isFavourite ?? false;
    const available = rawAvail ? parseBool(rawAvail, true) : existing?.available ?? true;

    const item: MenuItem = {
      id: existing?.id ?? `item-imp-${Date.now().toString(36)}-${i}`,
      name,
      description: description || existing?.description || 'Imported from menu sheet',
      categoryId,
      categoryName,
      pricingMode,
      directPricePaise,
      variants,
      modifierGroupIds: existing?.modifierGroupIds ?? [],
      available,
      isFavourite,
      vegType,
    };

    rows.push({
      rowNumber,
      name,
      categoryName,
      action: existing ? 'UPDATE' : 'CREATE',
      summaryPrice,
      item,
    });
  }

  return { rows, sheetName };
}

export const SAMPLE_MENU_ROWS = [
  {
    'Item Name': 'Paneer Tikka Roll',
    Category: 'Starters',
    Price: 210,
    'Half Price': '',
    'Full Price': '',
    'Veg / Non-Veg': 'Veg',
    Favourite: 'Yes',
    Available: 'Yes',
  },
  {
    'Item Name': 'Dal Tadka',
    Category: 'Main course',
    Price: '',
    'Half Price': 150,
    'Full Price': 230,
    'Veg / Non-Veg': 'Veg',
    Favourite: 'Yes',
    Available: 'Yes',
  },
  {
    'Item Name': 'Fresh Lime Soda',
    Category: 'Beverages',
    Price: 95,
    'Half Price': '',
    'Full Price': '',
    'Veg / Non-Veg': 'Veg',
    Favourite: 'No',
    Available: 'Yes',
  },
];

export async function downloadSampleMenuWorkbook(format: 'csv' | 'xlsx') {
  const XLSX = await import('xlsx');
  const worksheet = XLSX.utils.json_to_sheet(SAMPLE_MENU_ROWS);
  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
    { wch: 11 },
    { wch: 11 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Menu');

  if (format === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'appellopos-menu-template.csv';
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  XLSX.writeFile(workbook, 'appellopos-menu-template.xlsx');
}

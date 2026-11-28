import { useEffect, useMemo, useRef, useState } from 'react';
import { useSlashSearchShortcut } from '@/lib/keyboard';
import {
  Download,
  FileSpreadsheet,
  HelpCircle,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { usePos } from '@/store/posStore';
import { formatINR } from '@/lib/pricing';
import {
  downloadSampleMenuWorkbook,
  parseMenuSpreadsheet,
  type ParsedImportRow,
} from '@/lib/menuImport';
import { Button, Panel, StatusBadge, VegIndicator, cn } from '@/components/ui/Primitives';
import type { MenuItem } from '@/types/pos';

export function MenuManagementView() {
  const {
    categories,
    menuItems,
    saveMenuItem,
    deleteMenuItem,
    toggleMenuItemAvailability,
    toggleMenuItemFavourite,
    applyImportedItems,
    addCategory,
    isPinModalOpen,
  } = usePos();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [vegOnly, setVegOnly] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catModalOpen, setCatModalOpen] = useState(false);

  // Import CSV / Excel + Hover Format Guide State
  const [helpOpen, setHelpOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const menuSearchProps = useSlashSearchShortcut(searchInputRef, search, setSearch, isPinModalOpen);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isPinModalOpen) return;
      if (e.key === 'Escape') {
        if (helpOpen) {
          e.preventDefault();
          setHelpOpen(false);
          return;
        }
        if (importModalOpen) {
          e.preventDefault();
          setImportModalOpen(false);
          return;
        }
        if (catModalOpen) {
          e.preventDefault();
          setCatModalOpen(false);
          return;
        }
        if (editingItem) {
          e.preventDefault();
          setEditingItem(null);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPinModalOpen, helpOpen, importModalOpen, catModalOpen, editingItem]);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importRows, setImportRows] = useState<ParsedImportRow[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleImportFileSelect(file: File | null) {
    if (!file) return;
    setImportError(null);
    setImportFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseMenuSpreadsheet(buffer, categories, menuItems);
      if (parsed.rows.length === 0) {
        setImportError('No menu rows found. Ensure headers match the import guide (e.g. name, price_inr).');
        setImportRows([]);
        return;
      }
      setImportRows(parsed.rows);
    } catch {
      setImportError('Could not read file. Upload a valid .csv, .xlsx, or .xls spreadsheet.');
      setImportRows([]);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (vegOnly && item.vegType !== 'VEG') return false;
      if (catFilter === 'FAVOURITES' && !item.isFavourite) return false;
      else if (catFilter !== 'ALL' && catFilter !== 'FAVOURITES' && item.categoryId !== catFilter) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.categoryName.toLowerCase().includes(q);
    });
  }, [menuItems, search, catFilter, vegOnly]);

  function openNewItemModal() {
    const defaultCat = categories[0];
    setEditingItem({
      id: `item-${Date.now().toString(36)}`,
      name: '',
      description: '',
      categoryId: defaultCat?.id ?? 'cat-main',
      categoryName: defaultCat?.name ?? 'Main course',
      pricingMode: 'DIRECT',
      directPricePaise: 18000,
      variants: [
        { id: `v-${Date.now()}-1`, name: 'Half', pricePaise: 14000, isDefault: false },
        { id: `v-${Date.now()}-2`, name: 'Full', pricePaise: 24000, isDefault: true },
      ],
      modifierGroupIds: [],
      available: true,
      isFavourite: false,
      vegType: 'VEG',
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#0B0F19]">
            Menu management
          </h1>
          <p className="mt-1 text-[12px] text-[#475569]">
            Changes apply to new selections only, never to existing bills or KOTs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setCatModalOpen(true)}>
            Manage categories · {categories.length}
          </Button>

          <div className="relative flex items-center gap-1">
            <Button
              variant="secondary"
              onClick={() => {
                setImportRows([]);
                setImportFileName(null);
                setImportError(null);
                setImportModalOpen(true);
              }}
            >
              <Upload className="h-4 w-4" /> Import CSV / Excel
            </Button>

            <div
              className="relative"
              onMouseEnter={() => setHelpOpen(true)}
              onMouseLeave={() => setHelpOpen(false)}
            >
              <button
                type="button"
                onClick={() => setHelpOpen((o) => !o)}
                onFocus={() => setHelpOpen(true)}
                aria-label="Import format instructions"
                title="How to format CSV / Excel menu files"
                className={cn(
                  'flex h-[42px] w-[38px] items-center justify-center rounded-[8px] border text-[#475569] transition-colors',
                  helpOpen
                    ? 'border-[#014BAA] bg-[#EDF4FF] text-[#014BAA]'
                    : 'border-[#E2E7EF] bg-white hover:bg-[#F6F8FB] hover:text-[#014BAA]',
                )}
              >
                <HelpCircle className="h-4 w-4" />
              </button>

              {helpOpen ? (
                <div
                  role="tooltip"
                  className="absolute right-0 top-full z-40 mt-2 w-[380px] rounded-[12px] border border-[#E2E7EF] bg-white p-4 text-left shadow-xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-bold text-[#0B0F19]">
                        CSV / Excel Menu Import Guide
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#475569]">
                        Accepts <span className="font-semibold">.csv</span>,{' '}
                        <span className="font-semibold">.xlsx</span>, and{' '}
                        <span className="font-semibold">.xls</span> files. Matching dish names update
                        existing prices; new rows add items &amp; categories.
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-[8px] border border-[#E2E7EF] bg-[#FAFBFC] text-[11px]">
                    <div className="grid grid-cols-[105px_1fr] border-b border-[#E2E7EF] bg-[#F1F5F9] px-2.5 py-1.5 font-bold uppercase tracking-wider text-[#667085]">
                      <span>Column</span>
                      <span>Format &amp; Example</span>
                    </div>
                    <div className="divide-y divide-[#E2E7EF] px-2.5">
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">Item Name *</span>
                        <span className="text-[#475569]">Required · e.g. Paneer Tikka Roll</span>
                      </div>
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">Category</span>
                        <span className="text-[#475569]">e.g. Starters, Main course</span>
                      </div>
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">Price</span>
                        <span className="text-[#475569]">Single price · leave blank if sized</span>
                      </div>
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">* Price</span>
                        <span className="text-[#475569]">
                          Any size columns ending in Price (e.g. Half Price, Full Price, Quarter Price, Large Price)
                        </span>
                      </div>
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">Veg / Non-Veg</span>
                        <span className="text-[#475569]">Veg or Non-Veg</span>
                      </div>
                      <div className="grid grid-cols-[105px_1fr] py-1.5">
                        <span className="font-mono font-semibold text-[#0B0F19]">Favourite</span>
                        <span className="text-[#475569]">Yes / No (plus Available)</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] text-[#667085]">Need a starter sheet?</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void downloadSampleMenuWorkbook('csv')}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#014BAA] hover:bg-[#EDF4FF]"
                      >
                        <Download className="h-3 w-3" /> CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadSampleMenuWorkbook('xlsx')}
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#014BAA] hover:bg-[#EDF4FF]"
                      >
                        <Download className="h-3 w-3" /> Excel
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <Button onClick={openNewItemModal}>
            <Plus className="h-4 w-4" /> New item
          </Button>
        </div>
      </div>

      {/* Search + Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative min-w-[220px] flex-1 max-w-[360px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              {...menuSearchProps}
              placeholder={`Search ${menuItems.length} items…`}
              className="h-[44px] w-full rounded-[8px] border border-[#E2E7EF] bg-white pl-10 pr-4 text-[13px] focus:border-[#014BAA] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={cn(
              'inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border px-3 text-[12px] transition-colors',
              vegOnly
                ? 'border-[#187650] bg-[#EBF7F2] font-bold text-[#187650]'
                : 'border-[#E2E7EF] bg-white font-medium text-[#0B0F19] hover:bg-[#F6F8FB]',
            )}
          >
            <VegIndicator type="VEG" />
            Veg only
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCatFilter('ALL')}
            className={cn(
              'min-h-[38px] rounded-[6px] px-3 text-[12px]',
              catFilter === 'ALL'
                ? 'bg-[#014BAA] font-bold text-white'
                : 'border border-[#E2E7EF] bg-white text-[#0B0F19]',
            )}
          >
            All items · {menuItems.length}
          </button>
          <button
            type="button"
            onClick={() => setCatFilter('FAVOURITES')}
            className={cn(
              'inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] px-3 text-[12px]',
              catFilter === 'FAVOURITES'
                ? 'bg-[#014BAA] font-bold text-white'
                : 'border border-[#E2E7EF] bg-white text-[#0B0F19]',
            )}
          >
            <Star
              className={cn(
                'h-3.5 w-3.5',
                catFilter === 'FAVOURITES'
                  ? 'fill-white/30 text-white'
                  : 'fill-[#DCE8FC] text-[#3A7FD5]',
              )}
            />
            Favourites · {menuItems.filter((i) => i.isFavourite).length}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCatFilter(cat.id)}
              className={cn(
                'min-h-[38px] rounded-[6px] px-3 text-[12px]',
                catFilter === cat.id
                  ? 'bg-[#014BAA] font-bold text-white'
                  : 'border border-[#E2E7EF] bg-white text-[#0B0F19]',
              )}
            >
              {cat.name} · {menuItems.filter((i) => i.categoryId === cat.id).length}
            </button>
          ))}
        </div>
      </div>

      {/* Full-width Clean Items & Pricing Table */}
      <Panel className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-bold text-[#0B0F19]">Items & pricing</h2>
          <span className="text-[12px] text-[#667085]">
            Pin common items to POS Favourites for quick billing
          </span>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E7EF] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                <th className="py-2.5 pr-3">ITEM</th>
                <th className="py-2.5 px-3">CATEGORY</th>
                <th className="py-2.5 px-3">PRICING MODEL</th>
                <th className="py-2.5 px-3 text-center">FAVOURITE</th>
                <th className="py-2.5 px-3">AVAILABILITY</th>
                <th className="py-2.5 pl-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7EF]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#F6F8FB]/70">
                  <td className="py-3 pr-3 font-semibold text-[#0B0F19]">
                    <div className="flex items-center gap-2">
                      <VegIndicator type={item.vegType} />
                      <span>{item.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#475569]">{item.categoryName}</td>
                  <td className="py-3 px-3 font-mono text-[#0B0F19]">
                    {item.pricingMode === 'VARIANTS' && item.variants
                      ? item.variants
                          .map(
                            (v) =>
                              `${v.name} ${formatINR(v.pricePaise, { stripZeroDecimals: true })}`,
                          )
                          .join(' · ')
                      : `Direct · ${formatINR(item.directPricePaise ?? 0, { stripZeroDecimals: true })}`}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleMenuItemFavourite(item.id)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] hover:bg-[#EDF4FF]"
                      title={item.isFavourite ? 'Remove from Favourites' : 'Pin to Favourites'}
                      aria-label={`Toggle favourite for ${item.name}`}
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          item.isFavourite
                            ? 'fill-[#DCE8FC] text-[#3A7FD5]'
                            : 'text-[#CBD5E1] hover:text-[#3A7FD5]',
                        )}
                      />
                    </button>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleMenuItemAvailability(item.id)}
                      className="rounded-[4px] focus:outline-none"
                      title="Click to toggle 86 / availability"
                    >
                      <StatusBadge tone={item.available ? 'green' : 'red'}>
                        {item.available ? 'Available' : 'Unavailable'}
                      </StatusBadge>
                    </button>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => setEditingItem({ ...item })}
                      className="font-semibold text-[#014BAA] hover:underline"
                    >
                      Edit →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Edit / Create Item Modal */}
      {editingItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]">
          <div className="max-h-[90vh] w-full max-w-[540px] overflow-y-auto rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold text-[#0B0F19]">
                {menuItems.some((m) => m.id === editingItem.id) ? 'Edit menu item' : 'New menu item'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#475569] hover:bg-[#F6F8FB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-[13px]">
              <div>
                <label className="block text-[12px] font-semibold text-[#0B0F19]">Item name</label>
                <input
                  type="text"
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] px-3"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F19]">Category</label>
                  <select
                    value={editingItem.categoryId}
                    onChange={(e) => {
                      const cat = categories.find((c) => c.id === e.target.value);
                      setEditingItem({
                        ...editingItem,
                        categoryId: e.target.value,
                        categoryName: cat?.name ?? editingItem.categoryName,
                      });
                    }}
                    className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F19]">Dietary</label>
                  <select
                    value={editingItem.vegType}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        vegType: e.target.value as 'VEG' | 'NON_VEG',
                      })
                    }
                    className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] bg-white px-3"
                  >
                    <option value="VEG">Vegetarian</option>
                    <option value="NON_VEG">Non-vegetarian</option>
                  </select>
                </div>
              </div>

              {/* Direct vs Variants Mutual Exclusion */}
              <div>
                <label className="block text-[12px] font-semibold text-[#0B0F19]">
                  Pricing model (Direct OR Variants, never both)
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(['DIRECT', 'VARIANTS'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setEditingItem({
                          ...editingItem,
                          pricingMode: mode,
                          variants:
                            mode === 'VARIANTS' && !(editingItem.variants?.length)
                              ? [
                                  {
                                    id: `v-${Date.now()}-h`,
                                    name: 'Half',
                                    pricePaise: Math.round((editingItem.directPricePaise ?? 20000) * 0.65),
                                    isDefault: false,
                                  },
                                  {
                                    id: `v-${Date.now()}-f`,
                                    name: 'Full',
                                    pricePaise: editingItem.directPricePaise ?? 20000,
                                    isDefault: true,
                                  },
                                ]
                              : editingItem.variants,
                        })
                      }
                      className={cn(
                        'min-h-[38px] rounded-[6px] border text-[12px]',
                        editingItem.pricingMode === mode
                          ? 'border-[#014BAA] bg-[#EDF4FF] font-bold text-[#014BAA]'
                          : 'border-[#E2E7EF] bg-white text-[#475569]',
                      )}
                    >
                      {mode === 'DIRECT' ? 'Direct price' : 'Portion / Size variants'}
                    </button>
                  ))}
                </div>
              </div>

              {editingItem.pricingMode === 'DIRECT' ? (
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F19]">
                    Direct price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={(editingItem.directPricePaise ?? 0) / 100}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        directPricePaise: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                      })
                    }
                    className="mt-1 h-[42px] w-full rounded-[6px] border border-[#E2E7EF] px-3 font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-2 rounded-[8px] border border-[#E2E7EF] bg-[#F6F8FB] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-[#475569]">
                      Portion / size variants (1-tap buttons on POS cards)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const existing = editingItem.variants ?? [];
                        const next = [
                          ...existing,
                          {
                            id: `v-${Date.now().toString(36)}-${existing.length}`,
                            name: existing.length === 2 ? 'Large' : `Size ${existing.length + 1}`,
                            pricePaise: existing[existing.length - 1]?.pricePaise ?? 25000,
                            isDefault: false,
                          },
                        ];
                        setEditingItem({ ...editingItem, variants: next });
                      }}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-[#C7DCF9] bg-[#EDF4FF] px-2 py-1 text-[11px] font-bold text-[#014BAA] hover:bg-[#DCE8FC]"
                    >
                      <Plus className="h-3 w-3" /> Add size
                    </button>
                  </div>
                  {(editingItem.variants ?? []).map((v, idx) => (
                    <div key={v.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Size (e.g. Regular, Half, Large)"
                        value={v.name}
                        onChange={(e) => {
                          const next = [...(editingItem.variants ?? [])];
                          next[idx] = { ...v, name: e.target.value };
                          setEditingItem({ ...editingItem, variants: next });
                        }}
                        className="h-[36px] flex-1 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 text-[12px]"
                      />
                      <input
                        type="number"
                        min="0"
                        value={v.pricePaise / 100}
                        onChange={(e) => {
                          const next = [...(editingItem.variants ?? [])];
                          next[idx] = {
                            ...v,
                            pricePaise: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                          };
                          setEditingItem({ ...editingItem, variants: next });
                        }}
                        className="h-[36px] w-24 rounded-[6px] border border-[#E2E7EF] bg-white px-2.5 font-mono text-[12px]"
                      />
                      {(editingItem.variants?.length ?? 0) > 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = (editingItem.variants ?? []).filter((_, i) => i !== idx);
                            setEditingItem({ ...editingItem, variants: next });
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[#B42318] hover:bg-[#FFF0ED]"
                          aria-label={`Remove size ${v.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() =>
                    setEditingItem({
                      ...editingItem,
                      isFavourite: !editingItem.isFavourite,
                    })
                  }
                  className={cn(
                    'flex w-full items-center justify-between rounded-[8px] border px-3.5 py-2.5 text-left transition-colors',
                    editingItem.isFavourite
                      ? 'border-[#93B8F2] bg-[#EDF4FF]/60'
                      : 'border-[#E2E7EF] bg-[#F6F8FB]/70',
                  )}
                >
                  <div>
                    <p className="text-[12px] font-semibold text-[#0B0F19]">
                      Pin to Favourites
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Keep common items at the top for fast counter billing
                    </p>
                  </div>
                  <Star
                    className={cn(
                      'h-5 w-5',
                      editingItem.isFavourite
                        ? 'fill-[#DCE8FC] text-[#3A7FD5]'
                        : 'text-[#CBD5E1]',
                    )}
                  />
                </button>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-2">
              {menuItems.some((m) => m.id === editingItem.id) ? (
                <Button
                  variant="destructive"
                  onClick={() => {
                    deleteMenuItem(editingItem.id);
                    setEditingItem(null);
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Delete item
                </Button>
              ) : (
                <span />
              )}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditingItem(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={!editingItem.name.trim()}
                  onClick={() => {
                    saveMenuItem(editingItem);
                    setEditingItem(null);
                  }}
                >
                  Save item
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Manage Categories Modal */}
      {catModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-[420px] rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <h2 className="text-[18px] font-bold text-[#0B0F19]">Menu categories</h2>
            <div className="mt-3 space-y-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-[6px] border border-[#E2E7EF] px-3 py-2 text-[13px]"
                >
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-[11px] text-[#667085]">
                    {menuItems.filter((i) => i.categoryId === c.id).length} items
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newCategoryName.trim()) {
                    e.preventDefault();
                    addCategory(newCategoryName);
                    setNewCategoryName('');
                  }
                }}
                placeholder="New category name"
                className="h-[42px] flex-1 rounded-[6px] border border-[#E2E7EF] px-3 text-[13px]"
              />
              <Button
                disabled={!newCategoryName.trim()}
                onClick={() => {
                  addCategory(newCategoryName);
                  setNewCategoryName('');
                }}
              >
                Add
              </Button>
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="secondary" onClick={() => setCatModalOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Import CSV / Excel Modal */}
      {importModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Import menu from CSV or Excel"
        >
          <div className="w-full max-w-[680px] rounded-[12px] border border-[#E2E7EF] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#EDF4FF] text-[#014BAA]">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-[18px] font-bold text-[#0B0F19]">Import CSV / Excel</h2>
                  <p className="text-[12px] text-[#475569]">
                    Upload a <span className="font-semibold">.csv</span>,{' '}
                    <span className="font-semibold">.xlsx</span>, or{' '}
                    <span className="font-semibold">.xls</span> sheet to create or update items.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded p-1 hover:bg-[#F6F8FB]"
                aria-label="Close import modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 rounded-[10px] border border-dashed border-[#CBD5E1] bg-[#FAFBFC] p-5 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  void handleImportFileSelect(f);
                  e.target.value = '';
                }}
                className="sr-only"
                id="menu-import-file-input"
              />
              <p className="text-[13px] font-semibold text-[#0B0F19]">
                {importFileName ? `Selected file: ${importFileName}` : 'Choose a CSV or Excel file'}
              </p>
              <p className="mt-1 text-[11px] text-[#667085]">
                Columns: <span className="font-mono">Item Name, Category, Price</span> — or custom size columns like <span className="font-mono">Half Price, Full Price, Large Price</span>
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" /> {importFileName ? 'Choose another file' : 'Select CSV / Excel file'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void downloadSampleMenuWorkbook('csv')}
                >
                  <Download className="h-3.5 w-3.5" /> Sample CSV
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void downloadSampleMenuWorkbook('xlsx')}
                >
                  <Download className="h-3.5 w-3.5" /> Sample Excel
                </Button>
              </div>
            </div>

            {importError ? (
              <div className="mt-3 rounded-[8px] border border-[#F8D0C8] bg-[#FFF0ED] px-3.5 py-2.5 text-[12px] font-medium text-[#B42318]">
                {importError}
              </div>
            ) : null}

            {importRows.length > 0 ? (
              <div className="mt-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-bold text-[#0B0F19]">
                    Preview ({importRows.length} rows)
                  </span>
                  <div className="flex gap-2">
                    <StatusBadge tone="green">
                      {importRows.filter((r) => r.action === 'CREATE').length} new
                    </StatusBadge>
                    <StatusBadge tone="blue">
                      {importRows.filter((r) => r.action === 'UPDATE').length} updates
                    </StatusBadge>
                    {importRows.some((r) => r.action === 'ERROR') ? (
                      <StatusBadge tone="red">
                        {importRows.filter((r) => r.action === 'ERROR').length} errors
                      </StatusBadge>
                    ) : null}
                  </div>
                </div>

                <div className="max-h-[240px] overflow-y-auto rounded-[8px] border border-[#E2E7EF]">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead className="sticky top-0 bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-[#667085]">
                      <tr className="border-b border-[#E2E7EF]">
                        <th className="py-2 pl-3 pr-2">ROW</th>
                        <th className="py-2 px-2">ITEM</th>
                        <th className="py-2 px-2">CATEGORY</th>
                        <th className="py-2 px-2">PRICE</th>
                        <th className="py-2 pl-2 pr-3">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E7EF]">
                      {importRows.map((row) => (
                        <tr key={row.rowNumber}>
                          <td className="py-2 pl-3 pr-2 font-mono text-[#667085]">{row.rowNumber}</td>
                          <td className="py-2 px-2 font-semibold text-[#0B0F19]">{row.name}</td>
                          <td className="py-2 px-2 text-[#475569]">{row.categoryName}</td>
                          <td className="py-2 px-2 font-mono text-[#0B0F19]">{row.summaryPrice}</td>
                          <td className="py-2 pl-2 pr-3">
                            {row.action === 'ERROR' ? (
                              <span className="font-semibold text-[#B42318]">
                                Error · {row.error}
                              </span>
                            ) : row.action === 'CREATE' ? (
                              <StatusBadge tone="green">Create new</StatusBadge>
                            ) : (
                              <StatusBadge tone="blue">Update existing</StatusBadge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setImportModalOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={importRows.filter((r) => Boolean(r.item)).length === 0}
                onClick={() => {
                  const validItems = importRows
                    .map((r) => r.item)
                    .filter((item): item is MenuItem => Boolean(item));
                  applyImportedItems(validItems);
                  setImportModalOpen(false);
                }}
              >
                Import {importRows.filter((r) => Boolean(r.item)).length} valid{' '}
                {importRows.filter((r) => Boolean(r.item)).length === 1 ? 'item' : 'items'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

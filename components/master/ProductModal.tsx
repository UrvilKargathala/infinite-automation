"use client";

import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useProductStore } from "@/lib/store/useProductStore";
import type { CurrencyCode } from "@/lib/utils/currency";
import type { Product } from "@/types";
import { Select } from "@/components/ui/Select";
import { priceError, skuKey, skuTakenMessage } from "@/lib/utils/productRules";
import { EMPTY_DRAFT, PriceEditor, usePriceRows, type PriceDraft, type PriceTexts } from "@/components/master/PriceEditor";

interface Props {
  open: boolean;
  onClose: () => void;
  product: Product | null;
}

export function ProductModal({ open, onClose, product }: Props) {
  const { products, add, update, brands, categoriesByBrand } = useProductStore();
  const allBrands = brands();

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [brand, setBrand] = useState("");
  const [category, setCategory] = useState("");
  const [hsn, setHsn] = useState("");
  const [description, setDescription] = useState("");
  const [prices, setPrices] = useState<PriceTexts>({});
  const [draft, setDraft] = useState<PriceDraft>(EMPTY_DRAFT);
  const { all: allPrices } = usePriceRows(prices, draft);
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [addingNewBrand, setAddingNewBrand] = useState(false);
  const [addingNewCategory, setAddingNewCategory] = useState(false);

  useEffect(() => {
    if (open) {
      if (product) {
        setName(product.name);
        setSku(product.sku);
        setBrand(product.brand);
        setCategory(product.category);
        setHsn(product.hsn);
        setDescription(product.description || "");
        const p: PriceTexts = {};
        for (const [c, v] of Object.entries(product.prices ?? {})) {
          p[c as CurrencyCode] = String(v);
        }
        if (Object.keys(p).length === 0 && product.price != null) {
          p.INR = String(product.price);
        }
        setPrices(p);
        setStatus(product.status);
      } else {
        setName("");
        setSku("");
        setBrand("");
        setCategory("");
        setHsn("");
        setDescription("");
        setPrices({});
        setStatus("Active");
      }
      setDraft(EMPTY_DRAFT);
      setAddingNewBrand(false);
      setAddingNewCategory(false);
    }
  }, [open, product]);

  const categories = brand ? categoriesByBrand(brand) : [];
  const parsedPrices: Partial<Record<CurrencyCode, number>> = {};
  for (const [c, v] of Object.entries(allPrices)) {
    const n = v ? Number(v) : NaN;
    if (!isNaN(n) && v?.trim()) parsedPrices[c as CurrencyCode] = n;
  }
  const badPrice = priceError(parsedPrices);
  // An older product that already shares its SKU stays editable; only a new or changed SKU has to be free.
  const skuOwner = skuKey(sku) && skuKey(sku) !== skuKey(product?.sku) ? products.find((p) => p.id !== product?.id && skuKey(p.sku) === skuKey(sku)) : undefined;
  const canSave = name.trim() && brand.trim() && category.trim() && !badPrice && !skuOwner;

  async function handleSave() {
    const data = {
      name: name.trim(),
      sku: sku.trim(),
      brand: brand.trim(),
      category: category.trim(),
      hsn: hsn.trim(),
      description: description.trim(),
      price: parsedPrices.INR ?? null,
      prices: parsedPrices,
      status,
    };
    try {
      if (product) {
        await update(product.id, data);
        toast.success("Product updated");
      } else {
        await add(data);
        toast.success("Product added");
      }
      onClose();
    } catch {
      // error toast already shown by the store
    }
  }

  const inputClass =
    "w-full bg-white border border-border rounded-lg py-2.5 px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-blue focus:outline-none transition-colors";
  const labelClass = "block text-sm text-text-primary mb-1";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? "Edit product" : "Add product"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={labelClass}>Product name</label>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div>
          <label className={labelClass}>SKU</label>
          <input className={inputClass} value={sku} onChange={(e) => setSku(e.target.value)} />
          {skuOwner && <p className="text-xs text-danger mt-1">{skuTakenMessage(sku, skuOwner.name)}</p>}
        </div>

        <div>
          <label className={labelClass}>Brand</label>
          {addingNewBrand ? (
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="New brand name"
                value={brand}
                onChange={(e) => { setBrand(e.target.value); setCategory(""); setAddingNewCategory(false); }}
                autoFocus
              />
              <button
                className="text-xs text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0"
                onClick={() => { setAddingNewBrand(false); setBrand(""); setCategory(""); }}
              >
                <ArrowLeft size={14} /> Back
              </button>
            </div>
          ) : (
            <Select
              className={inputClass}
              value={brand}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  setAddingNewBrand(true);
                  setBrand("");
                  setCategory("");
                } else {
                  setBrand(e.target.value);
                  setCategory("");
                  setAddingNewCategory(false);
                }
              }}
            >
              <option value="">Choose brand</option>
              {allBrands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
              <option value="__new__">+ Add new brand</option>
            </Select>
          )}
        </div>

        <div>
          <label className={labelClass}>Category</label>
          {addingNewCategory ? (
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="New category name"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                autoFocus
              />
              <button
                className="text-xs text-text-secondary hover:text-text-primary flex items-center gap-1 shrink-0"
                onClick={() => { setAddingNewCategory(false); setCategory(""); }}
              >
                <ArrowLeft size={14} /> Back
              </button>
            </div>
          ) : (
            <Select
              className={inputClass}
              value={category}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  setAddingNewCategory(true);
                  setCategory("");
                } else {
                  setCategory(e.target.value);
                }
              }}
            >
              <option value="">Choose category</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="__new__">+ Add new category</option>
            </Select>
          )}
        </div>

        <div>
          <label className={labelClass}>HSN Code</label>
          <input className={inputClass} value={hsn} onChange={(e) => setHsn(e.target.value)} />
        </div>

        <div className="col-span-2">
          <label className={labelClass}>Description</label>
          <textarea className={`${inputClass} resize-none`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Product description" />
        </div>

        <div className="col-span-2">
          <label className={labelClass}>Prices by currency</label>
          <PriceEditor prices={prices} onChange={setPrices} draft={draft} onDraft={setDraft} inputClass={inputClass} />
          {badPrice && <p className="text-xs text-danger mt-1">{badPrice}</p>}
        </div>

        <div className="col-span-2">
          <label className={labelClass}>Status</label>
          <Select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as "Active" | "Inactive")}>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </Select>
        </div>
      </div>
    </Modal>
  );
}

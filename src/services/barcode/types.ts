export interface BarcodeProduct {
  barcode: string;
  name: string;
  brand: string | null;
  servingSizeG: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  imageUrl: string | null;
  /** Grams or ml in the whole package (e.g. 400 for a 400 g can). */
  packageSizeG: number | null;
  source: string;
}

export interface BarcodeLookupProvider {
  readonly id: string;
  readonly name: string;
  lookup(barcode: string): Promise<BarcodeProduct | null>;
}

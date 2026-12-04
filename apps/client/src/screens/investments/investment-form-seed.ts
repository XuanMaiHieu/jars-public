import type {
  InvestmentAsset,
  InvestmentProduct,
  InvestmentProvider,
  InvestmentView,
} from "@jars/core";
import { isSilverProduct } from "./investment-silver-logic";

export interface FormTargetSelection {
  product: InvestmentProduct;
  provider: InvestmentProvider;
}

export interface ResolveFormSeedInput {
  mode: "mua" | "ban";
  investmentId?: string | undefined;
  paramProduct?: InvestmentProduct | undefined;
  paramProvider?: InvestmentProvider | undefined;
  paramAsset?: InvestmentAsset | undefined;
  isEdit: boolean;
  userPicked: boolean;
  alreadySeededById: boolean;
  alreadySeededByParams?: boolean;
  alreadySeededSellDefault: boolean;
  positionsLoaded: boolean;
  detailPosition?: Pick<InvestmentView, "id" | "product" | "provider"> | null;
  positions: readonly Pick<
    InvestmentView,
    "id" | "product" | "provider" | "heldMilli"
  >[];
}

export interface ResolveFormSeedResult {
  seed: FormTargetSelection | null;
  markSeededById: boolean;
  markSeededByParams: boolean;
  markSeededSellDefault: boolean;
  ready: boolean;
}

/** Xác định sản phẩm/tiệm cần seed một lần cho form Ghi. */
export function resolveFormTargetSeed(
  input: ResolveFormSeedInput,
): ResolveFormSeedResult {
  if (input.isEdit) {
    return {
      seed: null,
      markSeededById: false,
      markSeededByParams: false,
      markSeededSellDefault: false,
      ready: true,
    };
  }
  if (input.investmentId) {
    if (input.alreadySeededById) {
      return {
        seed: null,
        markSeededById: false,
        markSeededByParams: false,
        markSeededSellDefault: false,
        ready: true,
      };
    }
    const match =
      (input.detailPosition?.id === input.investmentId
        ? input.detailPosition
        : undefined) ??
      input.positions.find((p) => p.id === input.investmentId);
    if (!match) {
      return {
        seed: null,
        markSeededById: false,
        markSeededByParams: false,
        markSeededSellDefault: false,
        ready: false,
      };
    }
    return {
      seed: { product: match.product, provider: match.provider },
      markSeededById: true,
      markSeededByParams: false,
      markSeededSellDefault: false,
      ready: true,
    };
  }
  if (
    (input.paramProduct !== undefined ||
      input.paramProvider !== undefined ||
      input.paramAsset !== undefined) &&
    !input.userPicked &&
    !input.alreadySeededByParams
  ) {
    if (
      input.paramAsset === "silver" &&
      input.paramProduct === undefined &&
      input.mode === "ban"
    ) {
      const firstSilverHeld = input.positions.find(
        (p) => isSilverProduct(p.product) && p.heldMilli > 0,
      );
      if (firstSilverHeld) {
        return {
          seed: {
            product: firstSilverHeld.product,
            provider: input.paramProvider ?? firstSilverHeld.provider,
          },
          markSeededById: false,
          markSeededByParams: true,
          markSeededSellDefault: true,
          ready: true,
        };
      }
    }
    return {
      seed: {
        product:
          input.paramProduct ??
          (input.paramAsset === "silver" ? "silver_1kg" : "ring"),
        provider: input.paramProvider ?? "phuquy",
      },
      markSeededById: false,
      markSeededByParams: true,
      markSeededSellDefault: true,
      ready: true,
    };
  }
  if (
    input.mode === "ban" &&
    !input.userPicked &&
    !input.alreadySeededSellDefault
  ) {
    const firstHeld = input.positions.find((p) => p.heldMilli > 0);
    if (firstHeld) {
      return {
        seed: { product: firstHeld.product, provider: firstHeld.provider },
        markSeededById: false,
        markSeededByParams: false,
        markSeededSellDefault: true,
        ready: true,
      };
    }
    if (input.positionsLoaded) {
      return {
        seed: null,
        markSeededById: false,
        markSeededByParams: false,
        markSeededSellDefault: true,
        ready: true,
      };
    }
  }
  return {
    seed: null,
    markSeededById: false,
    markSeededByParams: false,
    markSeededSellDefault: false,
    ready: true,
  };
}

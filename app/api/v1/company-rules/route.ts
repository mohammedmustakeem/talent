import { createCompanyRule, listCompanyRules } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
import type { CompanyRuleInput } from "@/lib/types";
export const GET = (_: Request) => handle(listCompanyRules);
export const POST = (req: Request) => handle(async c => createCompanyRule(c, await body<CompanyRuleInput>(req)));

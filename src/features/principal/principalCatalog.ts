import { PRINCIPAL_REPORTS, type PrincipalReport } from '../../services/audit-core/uc03PrincipalInsights';

/** The Dealer principal reports: the name on the tab, the page title and one line on what it answers.
 *  `dates` says what the date filters mean on the report (none: they do not apply). */
export const PRINCIPAL_REPORT_INFO: Record<PrincipalReport, { label: string; title: string; description: string; dates: 'delivery' | 'dms' | 'outreach' | 'none' }> = {
  deliveries: {
    label: 'Deliveries', title: 'Deliveries', dates: 'delivery',
    description: 'What was delivered, with the vehicle\'s VIN on file: by month, dealership, outlet and model, and the bookings still open.',
  },
  products: {
    label: 'Products sold', title: 'Products sold on deliveries', dates: 'delivery',
    description: 'Finance, in-house insurance, accessories, FASTag, RSA, extended warranty and scrappage on confirmed deliveries.',
  },
  addons: {
    label: 'RSA · FASTag · Warranty', title: 'RSA, FASTag and extended warranty on deliveries', dates: 'delivery',
    description: 'Each product on its own: who sells it, on which models, against what the same models take elsewhere, and what matching the best dealership would bill.',
  },
  insurance: {
    label: 'Insurance', title: 'Insurance on deliveries', dates: 'delivery',
    description: 'Where the policies go: in-house against outside by outlet, model, customer and consultant, the outside agents, the premium not written in-house, and what each side pays.',
  },
  accessories: {
    label: 'Accessories', title: 'Accessories on deliveries', dates: 'delivery',
    description: 'Attach rate and rupees per delivery against what the same models bring elsewhere, the items fitted model by model, and accessories given back as discount.',
  },
  buyers: {
    label: 'Buyers', title: 'Who buys what', dates: 'delivery',
    description: 'The customer\'s age group and gender by model, and what each age group takes with the car.',
  },
  discount: {
    label: 'Inscope vs Outscope', title: 'Discount: Inscope against Outscope', dates: 'delivery',
    description: 'Discount per car and excess discount on Outscope deliveries against Inscope, model by model.',
  },
  consultants: {
    label: 'Sales consultants', title: 'Sales consultants', dates: 'delivery',
    description: 'Each consultant\'s deliveries, the discount they give against what the same models get elsewhere, and what they sell with the car.',
  },
  stock: {
    label: 'Stock age', title: 'Age of the stock delivered', dates: 'delivery',
    description: 'How old the vehicles were when sold, read from the VIN: who is selling older stock, on which models, and what it costs.',
  },
  outreach: {
    label: 'Customer outreach', title: 'Customer outreach', dates: 'outreach',
    description: 'Where the customers are and how they came, for deliveries and for bookings: by DMS or KYC PIN code and district, enquiry source, type and purchase type.',
  },
  market: {
    label: 'Market', title: 'Market and the dealerships', dates: 'none',
    description: 'The industry\'s and the maker\'s published retail by month, beside each dealership\'s deliveries.',
  },
};

export function principalReportFromParam(value: string | null): PrincipalReport {
  return value && (PRINCIPAL_REPORTS as readonly string[]).includes(value) ? (value as PrincipalReport) : 'deliveries';
}

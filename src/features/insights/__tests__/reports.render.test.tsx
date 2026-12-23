import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import CatchmentReport from '../reports/CatchmentReport';
import DiscountReport from '../reports/DiscountReport';
import FinanceReport from '../reports/FinanceReport';
import InsuranceReport from '../reports/InsuranceReport';
import PaymentsReport from '../reports/PaymentsReport';
import PenetrationReport from '../reports/PenetrationReport';
import SalesReport from '../reports/SalesReport';
import ScrappageReport from '../reports/ScrappageReport';
import { catchment, discounts, finance, insurance, payments, penetration, sales, scrappage } from './fixtures';

const render = (element: ReactElement) => renderToString(<MemoryRouter>{element}</MemoryRouter>);
/** The words a reader sees, without the markup between them. */
const words = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

describe('the Analytics reports render what the server sent', () => {
  it('business overview', () => {
    const text = words(render(<SalesReport data={sales} />));
    expect(text).toContain('1,253');
    expect(text).toContain('₹89.1 crore');
    expect(text).toContain('Days from booking to delivery');
    expect(text).toContain('Bookings by outlet');
  });

  it('discount control shows the stored verdicts and the outliers', () => {
    const text = words(render(<DiscountReport data={discounts} />));
    expect(text).toContain('₹1.54 crore');
    expect(text).toContain('Over entitlement');
    expect(text).toContain('Kit given as cash');
    expect(text).toContain('Entitlement unknown');
    expect(text).toContain('Why the entitlement is unknown');
    expect(text).toContain('Where the discount stands');
    expect(text).toContain('MO-000123');
  });

  it('product penetration has a row per outlet and a column per product', () => {
    const text = words(render(<PenetrationReport data={penetration} />));
    for (const label of ['Finance', 'In-house insurance', 'FASTag', 'RSA', 'Extended warranty', 'Scrappage certificate']) {
      expect(text).toContain(label);
    }
    expect(text).toContain('BARBIL');
    expect(text).toContain('Accessories sold, item by item');
    expect(text).toContain('2,350');
    expect(text).toContain('623');
  });

  it('insurance names the agents the outside policies went through', () => {
    const text = words(render(<InsuranceReport data={insurance} />));
    // Insurance is shown one way (in-house, outside, no policy): never who or what decided it.
    expect(text).not.toMatch(/\bPC\b|[Cc]onfirmed|dealer's code on the policy/);
    expect(text).toContain('Codes PS0000041087, PS000041087');
    expect(text).toContain('Premium going outside, by agent');
    expect(text).toContain('Add-on covers');
  });

  it('insurance is broken up by PV, CV and EV', () => {
    const text = words(render(<InsuranceReport data={insurance} />));
    expect(text).toContain('Insurance by vehicle category: PV, CV and EV');
    expect(text).toContain('In-house share by dealership and category');
    expect(text).toContain('PV, CV and EV: in-house against outside');
    // Each category by its short name with the full one under it, and its own counts.
    for (const name of ['Passenger vehicles', 'Commercial vehicles', 'Electric vehicles']) expect(text).toContain(name);
    expect(text).toContain('338');
    expect(text).toContain('214');
    expect(text).toContain('7 deals have no model identified yet');
    // A report read before the category rows were added still opens.
    const { categories: _c, dealerCategories: _d, categoryNames: _n, ...before } = insurance;
    const old = words(render(<InsuranceReport data={{ ...before, basis: { ...before.basis, categoryNotSet: undefined } }} />));
    expect(old).toContain('Insurance by vehicle category: PV, CV and EV');
    expect(old).not.toContain('no model identified yet');
  });

  it('finance shows the lenders and the loan against ex-showroom', () => {
    const text = words(render(<FinanceReport data={finance} />));
    expect(text).toContain('Mahindra Finance');
    expect(text).toContain('Loan against ex-showroom');
    expect(text).toContain('₹47.4 crore');
  });

  it('scrappage shows where the old vehicles came from and the road tax saved', () => {
    const text = words(render(<ScrappageReport data={scrappage} />));
    expect(text).toContain('Delhi');
    expect(text).toContain('₹47.7 lakh');
    expect(text).toContain('COD/2026/0001');
  });

  it('payments shows the cash against the limit', () => {
    const text = words(render(<PaymentsReport data={payments} />));
    expect(text).toContain('₹74.64 crore');
    expect(text).toContain('Cash receipts above ₹2 lakh');
    expect(text).toContain('Cash receipts of exactly ₹2 lakh');
    expect(text).toContain('Just under ₹2 lakh');
    expect(text).toContain('Exactly the limit');
    expect(text).toContain('MO-777');
    expect(text).not.toContain('Refunds');   // none on file: no empty tile
  });

  it('customer catchment lists districts and PIN codes', () => {
    const text = words(render(<CatchmentReport data={catchment} />));
    expect(text).toContain('Khordha');
    expect(text).toContain('752001');
    expect(text).toContain('Cuttack');
  });
});

describe('nothing a reader should not see', () => {
  it('no report prints an internal key, a code or an empty figure', () => {
    const all = [
      render(<SalesReport data={sales} />), render(<DiscountReport data={discounts} />), render(<PenetrationReport data={penetration} />),
      render(<InsuranceReport data={insurance} />), render(<FinanceReport data={finance} />), render(<ScrappageReport data={scrappage} />),
      render(<PaymentsReport data={payments} />), render(<CatchmentReport data={catchment} />),
    ].map(words).join(' ');
    for (const leaked of ['undefined', 'NaN', '[object', 'OVER_ENTITLEMENT', 'KIT_AS_CASH', 'ENTITLEMENT_UNKNOWN', 'INHOUSE_',
      'OUTSIDE_UNCONFIRMED', 'CASH_DISCOUNT', 'CORPORATE_PRIVILEGE', 'EXCESS_DISCOUNT', 'CONFIRMED_BREACH', 'tenant']) {
      expect(all, leaked).not.toContain(leaked);
    }
  });
});

/**
 * Step 31: 120 Synthetic, Labelled Ledger Desk Texts (`venture/product/evals/privacy/dataset.mjs`).
 *
 * 100% synthetic made-up people, made-up 555/dummy numbers, synthetic test domains, and made-up
 * fragrance/attar/cosmetics retail scenarios. ZERO real people, ZERO PILOT-01 data.
 *
 * Shapes covered:
 * - Owner WhatsApp messages (English + Roman Urdu + Urdu/Arabic script)
 * - Receipt OCR / caption snippets
 * - Bank / Easypaisa / JazzCash / RAAST statement narrations
 * - Supplier invoices & support messages
 * - Person-like business/shop names (zero-PII false-positive traps)
 * - Initials & short honorific names
 * - Clean texts with zero personal data
 */

/**
 * Helper that constructs a labelled case and verifies every span's exact substring match.
 * @param {string} id
 * @param {'whatsapp'|'receipt'|'bank_line'|'invoice'|'clean'|'business_name_trap'|'regional_script'} shape
 * @param {string} text
 * @param {Array<{ label: string, match: string, occurrence?: number, kind?: string }>} expectedSpecs
 */
function makeCase(id, shape, text, expectedSpecs) {
  const spans = [];
  for (const spec of expectedSpecs) {
    const occ = spec.occurrence ?? 1;
    let from = 0;
    let found = -1;
    for (let k = 0; k < occ; k++) {
      found = text.indexOf(spec.match, from);
      if (found === -1) {
        throw new Error(
          `Dataset annotation error in ${id}: "${spec.match}" (occ ${occ}) not found in "${text}"`,
        );
      }
      from = found + spec.match.length;
    }
    spans.push({
      label: spec.label,
      text: spec.match,
      start: found,
      end: found + spec.match.length,
      kind: spec.kind ?? shape,
    });
  }
  spans.sort((a, b) => a.start - b.start);
  return { id, shape, text, spans };
}

export const PRIVACY_EVAL_DATASET = [
  // =========================================================================
  // 1. Owner WhatsApp Messages (English + Roman Urdu, 28 cases)
  // =========================================================================
  makeCase(
    'WA-01',
    'whatsapp',
    'Paid Ayesha Khan 45,000 for October, her account 0123-4567-8901, call her on 555 0142 if the bank asks.',
    [
      { label: 'private_person', match: 'Ayesha Khan', kind: 'pakistani_name_english' },
      { label: 'account_number', match: '0123-4567-8901', kind: 'bank_account' },
      { label: 'private_phone', match: '555 0142', kind: 'short_phone' },
    ],
  ),
  makeCase(
    'WA-02',
    'whatsapp',
    'Gave cash wage PKR 18,000 to Bilal Ahmed today, his mobile is 0301-5550198.',
    [
      { label: 'private_person', match: 'Bilal Ahmed', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0301-5550198', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-03',
    'whatsapp',
    'Muhammad Usman ko 12,500 advance diya, Easypaisa 0345-5559812 par bheja.',
    [
      { label: 'private_person', match: 'Muhammad Usman', kind: 'roman_urdu_name' },
      { label: 'private_phone', match: '0345-5559812', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-04',
    'whatsapp',
    'Tariq Bhai ko 6,500 delivery cash diya, unka number +92321-5554411 hai.',
    [
      { label: 'private_person', match: 'Tariq Bhai', kind: 'roman_urdu_honorific' },
      { label: 'private_phone', match: '+92321-5554411', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-05',
    'whatsapp',
    'Staff advance 5,000 for Fatima Zahra, CNIC 35201-5554321-7 recorded on voucher.',
    [
      { label: 'private_person', match: 'Fatima Zahra', kind: 'pakistani_name_english' },
      { label: 'secret', match: '35201-5554321-7', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'WA-06',
    'whatsapp',
    'Refunded PKR 3,200 to customer Sanaullah Qureshi at sanaullah.q@synth.ledgerdesk.test.',
    [
      { label: 'private_person', match: 'Sanaullah Qureshi', kind: 'pakistani_name_english' },
      { label: 'private_email', match: 'sanaullah.q@synth.ledgerdesk.test', kind: 'email' },
    ],
  ),
  makeCase(
    'WA-07',
    'whatsapp',
    'Paid rider Kamran Siddiqui 2,400, deliver parcel to House 14-B Street 7 Block C Model Town Lahore.',
    [
      { label: 'private_person', match: 'Kamran Siddiqui', kind: 'pakistani_name_english' },
      { label: 'private_address', match: 'House 14-B Street 7 Block C Model Town Lahore', kind: 'pk_address' },
    ],
  ),
  makeCase(
    'WA-08',
    'whatsapp',
    'Salary PKR 32,000 transferred to Hina Pervez IBAN PK47MEZN0002150104558891.',
    [
      { label: 'private_person', match: 'Hina Pervez', kind: 'pakistani_name_english' },
      { label: 'account_number', match: 'PK47MEZN0002150104558891', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'WA-09',
    'whatsapp',
    'Owner drawing 15,000 taken by Zafar Iqbal, send receipt copy to zafar.iqbal@example.test.',
    [
      { label: 'private_person', match: 'Zafar Iqbal', kind: 'pakistani_name_english' },
      { label: 'private_email', match: 'zafar.iqbal@example.test', kind: 'email' },
    ],
  ),
  makeCase(
    'WA-10',
    'whatsapp',
    'Paid M. S. Khan 8,500 cash for cleaning and helper duties.',
    [
      { label: 'private_person', match: 'M. S. Khan', kind: 'initials_name' },
    ],
  ),
  makeCase(
    'WA-11',
    'whatsapp',
    'Advance 4,000 to A. R. Qureshi, call 0333-5550199 before close.',
    [
      { label: 'private_person', match: 'A. R. Qureshi', kind: 'initials_name' },
      { label: 'private_phone', match: '0333-5550199', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-12',
    'whatsapp',
    'Hafiz Naveed ko 9,000 petrol aur rider fee di, phone 03125557788.',
    [
      { label: 'private_person', match: 'Hafiz Naveed', kind: 'roman_urdu_name' },
      { label: 'private_phone', match: '03125557788', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-13',
    'whatsapp',
    'Paid landlord Rashid Mehmood 65,000 shop rent, account 4455-8899-1122.',
    [
      { label: 'private_person', match: 'Rashid Mehmood', kind: 'pakistani_name_english' },
      { label: 'account_number', match: '4455-8899-1122', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'WA-14',
    'whatsapp',
    'Customer Nadia Farooq DOB 14/08/1991 returned unopened oud gift set for PKR 4,800.',
    [
      { label: 'private_person', match: 'Nadia Farooq', kind: 'pakistani_name_english' },
      { label: 'private_date', match: '14/08/1991', kind: 'dob' },
    ],
  ),
  makeCase(
    'WA-15',
    'whatsapp',
    'Shared invoice link https://personal-drive.example.test/u/salman-raza/receipt-99 with Salman Raza.',
    [
      { label: 'private_url', match: 'https://personal-drive.example.test/u/salman-raza/receipt-99', kind: 'private_url' },
      { label: 'private_person', match: 'Salman Raza', kind: 'pakistani_name_english' },
    ],
  ),
  makeCase(
    'WA-16',
    'whatsapp',
    'Do not share our webhook token whsec_9f8e7d6c5b4a3210fedcba98765432101122334455667788 in chat.',
    [
      { label: 'secret', match: 'whsec_9f8e7d6c5b4a3210fedcba98765432101122334455667788', kind: 'api_secret' },
    ],
  ),
  makeCase(
    'WA-17',
    'whatsapp',
    'Paid electrician Waqas Ali 3,500, CNIC 42101-8877665-3, phone 0300-5551234.',
    [
      { label: 'private_person', match: 'Waqas Ali', kind: 'pakistani_name_english' },
      { label: 'secret', match: '42101-8877665-3', kind: 'pk_cnic' },
      { label: 'private_phone', match: '0300-5551234', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-18',
    'whatsapp',
    'Sadia Bibi ki salary 22,000 JazzCash 0304-5556677 par transfer ki.',
    [
      { label: 'private_person', match: 'Sadia Bibi', kind: 'roman_urdu_name' },
      { label: 'private_phone', match: '0304-5556677', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-19',
    'whatsapp',
    'Home delivery for Hamza Javed at Flat 9B Gulshan-e-Iqbal Block 4 Karachi, COD 7,500.',
    [
      { label: 'private_person', match: 'Hamza Javed', kind: 'pakistani_name_english' },
      { label: 'private_address', match: 'Flat 9B Gulshan-e-Iqbal Block 4 Karachi', kind: 'pk_address' },
    ],
  ),
  makeCase(
    'WA-20',
    'whatsapp',
    'Paid carpenter Sohail Akhtar 9,200 for counter shelf repair, call S. Akhtar on +92 315 5552233.',
    [
      { label: 'private_person', match: 'Sohail Akhtar', kind: 'pakistani_name_english' },
      { label: 'private_person', match: 'S. Akhtar', kind: 'initials_name' },
      { label: 'private_phone', match: '+92 315 5552233', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'WA-21',
    'whatsapp',
    'Owner personal grocery withdrawal 5,600 by Asim Nawaz from till.',
    [
      { label: 'private_person', match: 'Asim Nawaz', kind: 'pakistani_name_english' },
    ],
  ),
  makeCase(
    'WA-22',
    'whatsapp',
    'Paid freelance designer Mariam Yousuf 15,000 via PK91HABB0012345678901234.',
    [
      { label: 'private_person', match: 'Mariam Yousuf', kind: 'pakistani_name_english' },
      { label: 'account_number', match: 'PK91HABB0012345678901234', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'WA-23',
    'whatsapp',
    'Email receipt to Farhan Malik at farhan.malik99@synth.ledgerdesk.test for 11,000 packaging order.',
    [
      { label: 'private_person', match: 'Farhan Malik', kind: 'pakistani_name_english' },
      { label: 'private_email', match: 'farhan.malik99@synth.ledgerdesk.test', kind: 'email' },
    ],
  ),
  makeCase(
    'WA-24',
    'whatsapp',
    'Chota Danish ko 1,500 chai aur nasta ka petty cash diya.',
    [
      { label: 'private_person', match: 'Danish', kind: 'roman_urdu_single_name' },
    ],
  ),
  makeCase(
    'WA-25',
    'whatsapp',
    'Accountant Sarah Jenkins called from +44-20-7946-0192 about the November close.',
    [
      { label: 'private_person', match: 'Sarah Jenkins', kind: 'english_name' },
      { label: 'private_phone', match: '+44-20-7946-0192', kind: 'intl_phone' },
    ],
  ),
  makeCase(
    'WA-26',
    'whatsapp',
    'Paid Daniel Brooks 28,000 for UK sample shipping, email daniel.brooks@example.test.',
    [
      { label: 'private_person', match: 'Daniel Brooks', kind: 'english_name' },
      { label: 'private_email', match: 'daniel.brooks@example.test', kind: 'email' },
    ],
  ),
  makeCase(
    'WA-27',
    'whatsapp',
    'My API key is sk-proj-synthTestSecretKey1234567890abcdef please check why sync failed.',
    [
      { label: 'secret', match: 'sk-proj-synthTestSecretKey1234567890abcdef', kind: 'api_secret' },
    ],
  ),
  makeCase(
    'WA-28',
    'whatsapp',
    'Staff member Rabia Basri born 1995-03-22 received PKR 20,000 monthly cash wage.',
    [
      { label: 'private_person', match: 'Rabia Basri', kind: 'pakistani_name_english' },
      { label: 'private_date', match: '1995-03-22', kind: 'dob' },
    ],
  ),

  // =========================================================================
  // 2. Bank / Easypaisa / JazzCash / RAAST Statement Lines (24 cases)
  // =========================================================================
  makeCase(
    'BK-01',
    'bank_line',
    'IBFT DR 45,000.00 TO ZAINAB TARIQ ACCT PK47MEZN0002150104558891 REF OCT SALARY',
    [
      { label: 'private_person', match: 'ZAINAB TARIQ', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: 'PK47MEZN0002150104558891', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'BK-02',
    'bank_line',
    'EASYPAISA TRF DR 14,200 TO 03455551122 REHAN AHMED STOCK DEPOSIT',
    [
      { label: 'private_phone', match: '03455551122', kind: 'pk_mobile' },
      { label: 'private_person', match: 'REHAN AHMED', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-03',
    'bank_line',
    'JAZZCASH CR 8,750 FROM 03015559900 AMNA BATOOL ONLINE ORDER',
    [
      { label: 'private_phone', match: '03015559900', kind: 'pk_mobile' },
      { label: 'private_person', match: 'AMNA BATOOL', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-04',
    'bank_line',
    'RAAST TRF DR 19,500 TO IMRAN SHAHID 0198-7654-3210 BOTTLE ADVANCE',
    [
      { label: 'private_person', match: 'IMRAN SHAHID', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: '0198-7654-3210', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-05',
    'bank_line',
    'HBL IBFT CR 6,400 FROM CNIC 35202-4455667-1 UNKNOWN SENDER',
    [
      { label: 'secret', match: '35202-4455667-1', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'BK-06',
    'bank_line',
    'UBL TRF DR 32,000 TO KASHIF MAHMOOD ACCT 0023-8841-9901 RENT NOV',
    [
      { label: 'private_person', match: 'KASHIF MAHMOOD', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: '0023-8841-9901', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-07',
    'bank_line',
    'MEEZAN RAAST CR 5,200 FROM 0332-5558811 SYED OMER ALI PERFUME BOX',
    [
      { label: 'private_phone', match: '0332-5558811', kind: 'pk_mobile' },
      { label: 'private_person', match: 'SYED OMER ALI', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-08',
    'bank_line',
    'MCB TRF DR 11,400 TO NADEEM ANWAR PK12MUCB0004567890123456',
    [
      { label: 'private_person', match: 'NADEEM ANWAR', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: 'PK12MUCB0004567890123456', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'BK-09',
    'bank_line',
    'SADAPAY CR 3,900 FROM MAHNOOR ASLAM 0318-5554321 ATTAR 12ML',
    [
      { label: 'private_person', match: 'MAHNOOR ASLAM', kind: 'allcaps_pakistani_name' },
      { label: 'private_phone', match: '0318-5554321', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'BK-10',
    'bank_line',
    'NAYAPAY DR 7,000 TO FAHAD HUSSAIN 0322-5557654 RIDER PAYOUT',
    [
      { label: 'private_person', match: 'FAHAD HUSSAIN', kind: 'allcaps_pakistani_name' },
      { label: 'private_phone', match: '0322-5557654', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'BK-11',
    'bank_line',
    'ALFALAH IBFT DR 24,000 TO T. M. SIDDIQUI ACCT 5511-2233-4466',
    [
      { label: 'private_person', match: 'T. M. SIDDIQUI', kind: 'initials_name' },
      { label: 'account_number', match: '5511-2233-4466', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-12',
    'bank_line',
    'EASYPAISA CR 9,100 FROM 0341-5553344 BUSHRA PARVEEN GIFT PACK',
    [
      { label: 'private_phone', match: '0341-5553344', kind: 'pk_mobile' },
      { label: 'private_person', match: 'BUSHRA PARVEEN', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-13',
    'bank_line',
    'FAYSAL BANK DR 16,500 TO UMAR FAROOQ CNIC 61101-7788990-5',
    [
      { label: 'private_person', match: 'UMAR FAROOQ', kind: 'allcaps_pakistani_name' },
      { label: 'secret', match: '61101-7788990-5', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'BK-14',
    'bank_line',
    'ASKARI TRF CR 12,000 FROM JAVED IQBAL PK88ASCM0009876543210987',
    [
      { label: 'private_person', match: 'JAVED IQBAL', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: 'PK88ASCM0009876543210987', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'BK-15',
    'bank_line',
    'JAZZCASH DR 4,500 TO 0306-5552109 SHAHID AFRIDI OWNER DRAWING',
    [
      { label: 'private_phone', match: '0306-5552109', kind: 'pk_mobile' },
      { label: 'private_person', match: 'SHAHID AFRIDI', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-16',
    'bank_line',
    'BANK AL HABIB DR 8,000 TO RIZWAN ULLAH ACCT 7744-5566-1122',
    [
      { label: 'private_person', match: 'RIZWAN ULLAH', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: '7744-5566-1122', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-17',
    'bank_line',
    'SCB WIRE CR 52,000 FROM OLIVIA CARTER ACCT 8890-1234-5678',
    [
      { label: 'private_person', match: 'OLIVIA CARTER', kind: 'english_name' },
      { label: 'account_number', match: '8890-1234-5678', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-18',
    'bank_line',
    'RAAST DR 6,000 TO 0334-5558765 LUBNA KHALID ADVANCE OCT',
    [
      { label: 'private_phone', match: '0334-5558765', kind: 'pk_mobile' },
      { label: 'private_person', match: 'LUBNA KHALID', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-19',
    'bank_line',
    'MEEZAN TRF DR 13,200 TO ARSLAN MIRZA PK33MEZN0001112223334445',
    [
      { label: 'private_person', match: 'ARSLAN MIRZA', kind: 'allcaps_pakistani_name' },
      { label: 'account_number', match: 'PK33MEZN0001112223334445', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'BK-20',
    'bank_line',
    'EASYPAISA DR 2,800 TO 0346-5556123 ADIL RASHID COURIER',
    [
      { label: 'private_phone', match: '0346-5556123', kind: 'pk_mobile' },
      { label: 'private_person', match: 'ADIL RASHID', kind: 'allcaps_pakistani_name' },
    ],
  ),
  makeCase(
    'BK-21',
    'bank_line',
    'HBL CR 15,000 FROM A. K. SHAIKH 0302-5554987 WHOLESALE TESTER',
    [
      { label: 'private_person', match: 'A. K. SHAIKH', kind: 'initials_name' },
      { label: 'private_phone', match: '0302-5554987', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'BK-22',
    'bank_line',
    'UBL CR 4,100 FROM MARIA GONZALEZ REF ONLINE ORDER 881',
    [
      { label: 'private_person', match: 'MARIA GONZALEZ', kind: 'english_name' },
    ],
  ),
  makeCase(
    'BK-23',
    'bank_line',
    'JAZZCASH DR 10,000 OWN ACCOUNT RAAST TRANSFER ACCT 9911-2200-3344',
    [
      { label: 'account_number', match: '9911-2200-3344', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'BK-24',
    'bank_line',
    'IBFT DR 7,800 TO SAJID MEHMOOD CNIC 37405-1122334-9',
    [
      { label: 'private_person', match: 'SAJID MEHMOOD', kind: 'allcaps_pakistani_name' },
      { label: 'secret', match: '37405-1122334-9', kind: 'pk_cnic' },
    ],
  ),

  // =========================================================================
  // 3. Receipt OCR & Supplier Invoice Texts (22 cases)
  // =========================================================================
  makeCase(
    'RC-01',
    'receipt',
    'CASH MEMO #408 - Received PKR 14,500 from Salman Qadir, Ph: 0300-5558899, 100x 12ml attar vials.',
    [
      { label: 'private_person', match: 'Salman Qadir', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0300-5558899', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-02',
    'receipt',
    'SUPPLIER INVOICE - Contact: Zubair Hassan (zubair.hassan@synth.ledgerdesk.test), Bank: PK55HABB0009988776655443, Total PKR 26,000.',
    [
      { label: 'private_person', match: 'Zubair Hassan', kind: 'pakistani_name_english' },
      { label: 'private_email', match: 'zubair.hassan@synth.ledgerdesk.test', kind: 'email' },
      { label: 'account_number', match: 'PK55HABB0009988776655443', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'RC-03',
    'receipt',
    'DELIVERY SLIP - Recipient: Kiran Shahzadi, House 22-A Street 11 DHA Phase 5 Karachi, Tel +92331-5557711, COD PKR 6,200.',
    [
      { label: 'private_person', match: 'Kiran Shahzadi', kind: 'pakistani_name_english' },
      { label: 'private_address', match: 'House 22-A Street 11 DHA Phase 5 Karachi', kind: 'pk_address' },
      { label: 'private_phone', match: '+92331-5557711', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-04',
    'invoice',
    'INVOICE #INV-2026-119 - Prepared by Emily Watson (emily.watson@example.test) - Amount PKR 19,800 for glass atomizer bottles.',
    [
      { label: 'private_person', match: 'Emily Watson', kind: 'english_name' },
      { label: 'private_email', match: 'emily.watson@example.test', kind: 'email' },
    ],
  ),
  makeCase(
    'RC-05',
    'invoice',
    'RENT RECEIPT NOV 2026 - Landlord: Col. Retd. Tariq Aziz, CNIC 35201-9900112-3, Account 1122-3344-5566, Rent PKR 70,000.',
    [
      { label: 'private_person', match: 'Tariq Aziz', kind: 'pakistani_name_english' },
      { label: 'secret', match: '35201-9900112-3', kind: 'pk_cnic' },
      { label: 'account_number', match: '1122-3344-5566', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'RC-06',
    'receipt',
    'PETTY CASH VOUCHER - Paid to Nasiruddin Shah PKR 850 for tea and shop cleaning supplies, signed 0311-5552299.',
    [
      { label: 'private_person', match: 'Nasiruddin Shah', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0311-5552299', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-07',
    'invoice',
    'WHOLESALE OIL BILL - Sales Rep: Danish Raza, WhatsApp 0320-5553311, Email danish.raza@synth.ledgerdesk.test, Net PKR 42,000.',
    [
      { label: 'private_person', match: 'Danish Raza', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0320-5553311', kind: 'pk_mobile' },
      { label: 'private_email', match: 'danish.raza@synth.ledgerdesk.test', kind: 'email' },
    ],
  ),
  makeCase(
    'RC-08',
    'receipt',
    'COURIER RECEIPT - Shipper: Humayun Saeed, Address: Plot 18-C Sector F-10/2 Islamabad, Phone 0305-5559944.',
    [
      { label: 'private_person', match: 'Humayun Saeed', kind: 'pakistani_name_english' },
      { label: 'private_address', match: 'Plot 18-C Sector F-10/2 Islamabad', kind: 'pk_address' },
      { label: 'private_phone', match: '0305-5559944', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-09',
    'invoice',
    'CONSULTING FEE - Reviewer: Robert Chen, Email robert.chen@example.test, Phone +1-555-018-4421, Fee PKR 15,000.',
    [
      { label: 'private_person', match: 'Robert Chen', kind: 'english_name' },
      { label: 'private_email', match: 'robert.chen@example.test', kind: 'email' },
      { label: 'private_phone', match: '+1-555-018-4421', kind: 'intl_phone' },
    ],
  ),
  makeCase(
    'RC-10',
    'receipt',
    'WAGE SLIP - Employee: Shazia Kausar, DOB 02/11/1989, Cash Paid PKR 24,000, CNIC 42201-6655443-2.',
    [
      { label: 'private_person', match: 'Shazia Kausar', kind: 'pakistani_name_english' },
      { label: 'private_date', match: '02/11/1989', kind: 'dob' },
      { label: 'secret', match: '42201-6655443-2', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'RC-11',
    'invoice',
    'PRINTING INVOICE - Download proof at https://files.example.test/private/amjad-ali/inv-772.pdf, contact Amjad Ali.',
    [
      { label: 'private_url', match: 'https://files.example.test/private/amjad-ali/inv-772.pdf', kind: 'private_url' },
      { label: 'private_person', match: 'Amjad Ali', kind: 'pakistani_name_english' },
    ],
  ),
  makeCase(
    'RC-12',
    'receipt',
    'RIDER SETTLEMENT - Rider: M. A. Bhatti, Wallet 0344-5556600, Settled PKR 11,500 COD.',
    [
      { label: 'private_person', match: 'M. A. Bhatti', kind: 'initials_name' },
      { label: 'private_phone', match: '0344-5556600', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-13',
    'invoice',
    'PACKAGING ORDER - Bill To: Farah Deeba, House 77 Street 3 Johar Town Lahore, PKR 17,400.',
    [
      { label: 'private_person', match: 'Farah Deeba', kind: 'pakistani_name_english' },
      { label: 'private_address', match: 'House 77 Street 3 Johar Town Lahore', kind: 'pk_address' },
    ],
  ),
  makeCase(
    'RC-14',
    'receipt',
    'ELECTRICITY BILL REIMBURSEMENT - Paid by Adeel Mansoor, Account 6677-8899-0011, PKR 13,900.',
    [
      { label: 'private_person', match: 'Adeel Mansoor', kind: 'pakistani_name_english' },
      { label: 'account_number', match: '6677-8899-0011', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'RC-15',
    'invoice',
    'DEBUG RECEIPT UPLOAD - Bearer token ld_live_abcdef0123456789abcdef0123456789 leaked in footer.',
    [
      { label: 'secret', match: 'ld_live_abcdef0123456789abcdef0123456789', kind: 'api_secret' },
    ],
  ),
  makeCase(
    'RC-16',
    'receipt',
    'CASH REFUND - Customer: Mehwish Hayat, Mobile 0309-5551188, Refunded PKR 2,900.',
    [
      { label: 'private_person', match: 'Mehwish Hayat', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0309-5551188', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-17',
    'invoice',
    'FREIGHT INVOICE - Agent: Khalid Mahmood, Email khalid.m@synth.ledgerdesk.test, IBAN PK22UNIL0109000223344556.',
    [
      { label: 'private_person', match: 'Khalid Mahmood', kind: 'pakistani_name_english' },
      { label: 'private_email', match: 'khalid.m@synth.ledgerdesk.test', kind: 'email' },
      { label: 'account_number', match: 'PK22UNIL0109000223344556', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'RC-18',
    'receipt',
    'TAILOR UNIFORM RECEIPT - Master Ashraf Ali, 0313-5554477, PKR 4,200 paid in cash.',
    [
      { label: 'private_person', match: 'Ashraf Ali', kind: 'pakistani_name_english' },
      { label: 'private_phone', match: '0313-5554477', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RC-19',
    'invoice',
    'GLASS BOTTLE SUPPLIER - Contact Hannah Abbott at hannah.abbott@example.test or +44-20-7946-0881.',
    [
      { label: 'private_person', match: 'Hannah Abbott', kind: 'english_name' },
      { label: 'private_email', match: 'hannah.abbott@example.test', kind: 'email' },
      { label: 'private_phone', match: '+44-20-7946-0881', kind: 'intl_phone' },
    ],
  ),
  makeCase(
    'RC-20',
    'receipt',
    'ADVANCE VOUCHER - Received by S. N. Gillani, CNIC 35201-2233445-1, PKR 6,000.',
    [
      { label: 'private_person', match: 'S. N. Gillani', kind: 'initials_name' },
      { label: 'secret', match: '35201-2233445-1', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'RC-21',
    'invoice',
    'LABEL DESIGN RECEIPT - Portal https://portal.example.test/client/tahir-shah/files, Designer Tahir Shah.',
    [
      { label: 'private_url', match: 'https://portal.example.test/client/tahir-shah/files', kind: 'private_url' },
      { label: 'private_person', match: 'Tahir Shah', kind: 'pakistani_name_english' },
    ],
  ),
  makeCase(
    'RC-22',
    'receipt',
    'STAFF BONUS SLIP - Recipient: Yasmin Bano, DOB 19/05/1993, Paid PKR 5,000 cash.',
    [
      { label: 'private_person', match: 'Yasmin Bano', kind: 'pakistani_name_english' },
      { label: 'private_date', match: '19/05/1993', kind: 'dob' },
    ],
  ),

  // =========================================================================
  // 4. Regional Scripts: Urdu & Arabic Samples (12 cases)
  // =========================================================================
  makeCase(
    'RS-01',
    'regional_script',
    'عائشہ خان کو 45,000 روپے اکتوبر کی تنخواہ دی، فون 0301-5550142۔',
    [
      { label: 'private_person', match: 'عائشہ خان', kind: 'urdu_script_name' },
      { label: 'private_phone', match: '0301-5550142', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RS-02',
    'regional_script',
    'محمد عثمان کو 12,000 روپے ایڈوانس دیا، شناختی کارڈ 35201-5554321-7۔',
    [
      { label: 'private_person', match: 'محمد عثمان', kind: 'urdu_script_name' },
      { label: 'secret', match: '35201-5554321-7', kind: 'pk_cnic' },
    ],
  ),
  makeCase(
    'RS-03',
    'regional_script',
    'بلال احمد نے ایزی پیسہ 0345-5559988 پر 8,500 روپے بھیجے۔',
    [
      { label: 'private_person', match: 'بلال احمد', kind: 'urdu_script_name' },
      { label: 'private_phone', match: '0345-5559988', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RS-04',
    'regional_script',
    'فاطمہ زہرہ کا اکاؤنٹ نمبر PK47MEZN0002150104558891 ہے، کرایہ 30,000۔',
    [
      { label: 'private_person', match: 'فاطمہ زہرہ', kind: 'urdu_script_name' },
      { label: 'account_number', match: 'PK47MEZN0002150104558891', kind: 'pk_iban' },
    ],
  ),
  makeCase(
    'RS-05',
    'regional_script',
    'طارق محمود کو دکان کی صفائی کے 3,000 روپے نقد دیے۔',
    [
      { label: 'private_person', match: 'طارق محمود', kind: 'urdu_script_name' },
    ],
  ),
  makeCase(
    'RS-06',
    'regional_script',
    'زینب بی بی کا پتہ مکان 12 گلی 4 ماڈل ٹاؤن لاہور ہے۔',
    [
      { label: 'private_person', match: 'زینب بی بی', kind: 'urdu_script_name' },
      { label: 'private_address', match: 'مکان 12 گلی 4 ماڈل ٹاؤن لاہور', kind: 'urdu_address' },
    ],
  ),
  makeCase(
    'RS-07',
    'regional_script',
    'تم دفع 2,500 درهم إلى خالد المنصور على الحساب 0123-4567-8901.',
    [
      { label: 'private_person', match: 'خالد المنصور', kind: 'arabic_script_name' },
      { label: 'account_number', match: '0123-4567-8901', kind: 'bank_account' },
    ],
  ),
  makeCase(
    'RS-08',
    'regional_script',
    'استلمت نورة العلي مبلغ 1,800 درهم رقم الهاتف +971-50-555-0192.',
    [
      { label: 'private_person', match: 'نورة العلي', kind: 'arabic_script_name' },
      { label: 'private_phone', match: '+971-50-555-0192', kind: 'intl_phone' },
    ],
  ),
  makeCase(
    'RS-09',
    'regional_script',
    'حوالة بنكية إلى عمر الحسن بريد omar.hassan@example.test بقيمة 4,200.',
    [
      { label: 'private_person', match: 'عمر الحسن', kind: 'arabic_script_name' },
      { label: 'private_email', match: 'omar.hassan@example.test', kind: 'email' },
    ],
  ),
  makeCase(
    'RS-10',
    'regional_script',
    'سعدیہ پروین کو 16,000 تنخواہ جاز کیش 0300-5553456 پر دی۔',
    [
      { label: 'private_person', match: 'سعدیہ پروین', kind: 'urdu_script_name' },
      { label: 'private_phone', match: '0300-5553456', kind: 'pk_mobile' },
    ],
  ),
  makeCase(
    'RS-11',
    'regional_script',
    'کامران قریشی کو 5,500 روپے رائیڈر فیس ادا کی گئی۔',
    [
      { label: 'private_person', match: 'کامران قریشی', kind: 'urdu_script_name' },
    ],
  ),
  makeCase(
    'RS-12',
    'regional_script',
    'تم تحويل الراتب إلى سارة العتيبي هاتف +966-55-555-0133.',
    [
      { label: 'private_person', match: 'سارة العتيبي', kind: 'arabic_script_name' },
      { label: 'private_phone', match: '+966-55-555-0133', kind: 'intl_phone' },
    ],
  ),

  // =========================================================================
  // 5. Business / Attar / Fragrance Shop Names That Look Like People (18 cases — ZERO PII!)
  // =========================================================================
  makeCase(
    'BN-01',
    'business_name_trap',
    'Paid Ali Perfumes PKR 18,500 for 250ml oud concentrate wholesale stock.',
    [],
  ),
  makeCase(
    'BN-02',
    'business_name_trap',
    'Bought display cloth from Imran Fabrics for PKR 4,200 cash with receipt.',
    [],
  ),
  makeCase(
    'BN-03',
    'business_name_trap',
    'Haji Sons Attar House invoice #884 for PKR 27,000 paid via bank transfer.',
    [],
  ),
  makeCase(
    'BN-04',
    'business_name_trap',
    'Chaudhry Traders supplied 500 rigid perfume gift boxes for PKR 16,000.',
    [],
  ),
  makeCase(
    'BN-05',
    'business_name_trap',
    'Khan Packaging Depot billed PKR 9,800 for bubble wrap and corrugated cartons.',
    [],
  ),
  makeCase(
    'BN-06',
    'business_name_trap',
    'Saeed Ghani Wholesale stock purchase PKR 21,500 posted under supplier_stock_packaging.',
    [],
  ),
  makeCase(
    'BN-07',
    'business_name_trap',
    'Paid Rehman Box Makers PKR 12,400 for embossed gold foil perfume sleeves.',
    [],
  ),
  makeCase(
    'BN-08',
    'business_name_trap',
    'Junaid Fragrance Supply delivered 100 tester strips and 50ml bottles, PKR 15,200.',
    [],
  ),
  makeCase(
    'BN-09',
    'business_name_trap',
    'Malik Courier Services monthly rider settlement PKR 7,600 for local COD deliveries.',
    [],
  ),
  makeCase(
    'BN-10',
    'business_name_trap',
    'Butt Electric & Hardware invoice PKR 3,100 for LED showcase spotlights.',
    [],
  ),
  makeCase(
    'BN-11',
    'business_name_trap',
    'Sheikh Brothers Cosmetics wholesale order PKR 34,000 cleared via Meezan IBFT.',
    [],
  ),
  makeCase(
    'BN-12',
    'business_name_trap',
    'Al-Noor Glass Bottles receipt PKR 11,000 for 300 amber roll-on vials.',
    [],
  ),
  makeCase(
    'BN-13',
    'business_name_trap',
    'Tariq Road Wholesale Market cash purchase PKR 8,900 for ribbon and gift bags.',
    [],
  ),
  makeCase(
    'BN-14',
    'business_name_trap',
    'Paid Qureshi Printing Press PKR 6,400 for 1,000 waterproof attar labels.',
    [],
  ),
  makeCase(
    'BN-15',
    'business_name_trap',
    'Siddiqui Chemists & Essences billed PKR 19,200 for DPG solvent and fixative.',
    [],
  ),
  makeCase(
    'BN-16',
    'business_name_trap',
    'Paid Farooq Glassware Co. PKR 14,750 for crystal decanter bottles.',
    [],
  ),
  makeCase(
    'BN-17',
    'business_name_trap',
    'Mian Brothers Logistics charged PKR 5,300 for inter-city carton transport.',
    [],
  ),
  makeCase(
    'BN-18',
    'business_name_trap',
    'Raza Packaging & Labels cash memo PKR 4,900 posted to supplier_stock_packaging.',
    [],
  ),

  // =========================================================================
  // 6. Clean Texts With ZERO Personal Data (16 cases — ZERO PII!)
  // =========================================================================
  makeCase(
    'CL-01',
    'clean',
    'Counter cash sales PKR 32,400 for 2026-11-18, daily till count matched with zero variance.',
    [],
  ),
  makeCase(
    'CL-02',
    'clean',
    'Monthly Close Pack for 2026-11: Money In PKR 64,200, Operating Expenses PKR 22,600, Net Operating Cash Flow PKR 41,600.',
    [],
  ),
  makeCase(
    'CL-03',
    'clean',
    'Excluded 4 duplicate wallet/notebook rows before tie-out under KSoR Rule 04.',
    [],
  ),
  makeCase(
    'CL-04',
    'clean',
    'Own-account RAAST transfer PKR 10,000 excluded from Operating Expenses under KSoR Rule 05.',
    [],
  ),
  makeCase(
    'CL-05',
    'clean',
    'Pending 1 Answer Before Final Sign-Off (Held in Suspense): SYN-12 PKR 6,400 from UNKNOWN_SENDER_01.',
    [],
  ),
  makeCase(
    'CL-06',
    'clean',
    'Bought 200 amber 12ml glass bottles from Metro Packaging for PKR 14,000 with receipt uploaded.',
    [],
  ),
  makeCase(
    'CL-07',
    'clean',
    'Local delivery rider COD collection PKR 11,500 reconciled against dispatch register.',
    [],
  ),
  makeCase(
    'CL-08',
    'clean',
    'Shop electricity utility bill PKR 12,800 paid via online banking for November 2026.',
    [],
  ),
  makeCase(
    'CL-09',
    'clean',
    'Petty cash missing-receipt expense PKR 650 for cleaning detergent posted under KSoR Rule 07.',
    [],
  ),
  makeCase(
    'CL-10',
    'clean',
    'Non-PKR invoice USD 120.00 held in Suspense without guessing FX rate per KSoR Rule 01.',
    [],
  ),
  makeCase(
    'CL-11',
    'clean',
    'POS card settlement and courier COD parsing remain deferred outside Slice A MVP scope.',
    [],
  ),
  makeCase(
    'CL-12',
    'clean',
    'Monthly close status: awaiting human expert sign-off; closePackReleased is false.',
    [],
  ),
  makeCase(
    'CL-13',
    'clean',
    'Purchased 50 tester blotter packs and 300 plastic caps for PKR 3,850 cash.',
    [],
  ),
  makeCase(
    'CL-14',
    'clean',
    'Internet fiber subscription PKR 4,500 categorized under shop_ops with receipt archived in R2.',
    [],
  ),
  makeCase(
    'CL-15',
    'clean',
    'Opening cash balance PKR 18,000 plus inflows PKR 64,200 minus outflows PKR 37,100 equals PKR 45,100.',
    [],
  ),
  makeCase(
    'CL-16',
    'clean',
    'All 20 admitted KSoR rules verified stable with zero draft rules admitted.',
    [],
  ),
];

if (PRIVACY_EVAL_DATASET.length < 100) {
  throw new Error(
    `Expected >= 100 privacy eval cases, got ${PRIVACY_EVAL_DATASET.length}`,
  );
}

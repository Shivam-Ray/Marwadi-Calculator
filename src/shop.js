// Each practice counter is independent. Amounts are rupees, not annualised.
export const lessons = [
  {
    title: "Cash or credit?",
    story: "You bought tea for ₹60. A customer offers ₹100 in 45 days or ₹90 today. You need ₹60 to restock tomorrow.",
    question: "Which sale keeps your shop open?",
    labels: ["Cash in till", "Owed to you", "Profit"],
    start: [0, 0, 0],
    options: [
      ["Take ₹100 later", [0, 100, 40], "A profit, but no cash.", "You earned ₹40 on paper. The customer still owes you ₹100, so you can’t buy tomorrow’s tea."],
      ["Take ₹90 today", [90, 0, 30], "Tomorrow’s tea is covered.", "You made ₹10 less profit, but you have ₹90 in hand. Spend ₹60 on tea and you’ll still have ₹30."],
    ],
    best: 1, term: "Profit vs. cash",
  },
  {
    title: "Another tab?",
    story: "You start with ₹10. A café owes you ₹100 and wants another ₹80 on credit. The milkman needs ₹60 today.",
    question: "How will you pay him?",
    labels: ["Cash in till", "Owed to you", "Bill due"],
    start: [10, 100, 60],
    options: [
      ["Collect ₹60 first", [70, 40, 60], "You can pay the milkman.", "The café paid part of its old bill. You now have ₹70 without making a new sale. What customers still owe you is called receivables."],
      ["Add ₹80 to the tab", [10, 180, 60], "A bigger tab won’t pay bills.", "Customers owe you ₹180, but your till still holds just ₹10. These unpaid bills are receivables, not spendable cash."],
    ],
    best: 0, term: "Receivables",
  },
  {
    title: "A wholesale deal",
    story: "You sell two bags of rice a week. The supplier offers ten bags for ₹200, or two for ₹50. Rent of ₹100 is due tonight.",
    question: "How much rice should you buy?",
    labels: ["Cash in till", "Rice bags", "Rent due"],
    start: [200, 0, 100],
    options: [
      ["Buy 10 for ₹200", [0, 10, 100], "Full shelves. Empty till.", "You saved ₹5 per bag, but locked all ₹200 in five weeks of stock. That’s inventory you can’t use to pay rent."],
      ["Buy 2 for ₹50", [150, 2, 100], "A week’s stock and rent.", "You paid more per bag, but ₹150 is still available. Keep enough inventory to sell without tying up every rupee."],
    ],
    best: 1, term: "Inventory",
  },
  {
    title: "A little more time",
    story: "You have ₹50 and need spices for a wedding. The caterer will pay you ₹120 in seven days. Your supplier gives you a choice.",
    question: "Which deal can you afford?",
    labels: ["Cash in till", "Due today", "Due day 10"],
    start: [50, 0, 0],
    options: [
      ["Pay ₹85 on day 10", [50, 0, 85], "The customer pays first.", "You get ₹120 on day 7, then pay ₹85 on day 10. Supplier credit gives you time, at a cost of ₹5."],
      ["Pay ₹80 today", [50, 80, 0], "You’re ₹30 short.", "The cheaper deal requires cash you don’t have. Ask for supplier credit so you can collect from the caterer first."],
    ],
    best: 0, term: "Supplier credit",
  },
  {
    title: "Too much business?",
    story: "A hotel pays ₹100 per hamper next month. Each costs ₹60 to make today. You also need ₹60 for tomorrow’s regulars.",
    question: "What can you promise with ₹240?",
    labels: ["Cash in till", "Owed to you", "Profit"],
    start: [240, 0, 0],
    options: [
      ["Sell 4 hampers", [0, 400, 160], "Sold out. Stuck tomorrow.", "Your ₹160 profit won’t arrive as cash today. The order used all your working capital, leaving nothing for regulars."],
      ["Sell 3 hampers", [60, 300, 120], "Room to keep trading.", "Three hampers earn ₹120 profit while keeping ₹60 free for tomorrow. Growing sales takes working capital too."],
    ],
    best: 1, term: "Working capital",
  },
];

export const demand = [2, 1, 3, 2, 2];
export const target = 450;
export const opening = { day: 0, cash: 160, stock: 0, due: 0 };
export const balance = shop => [shop.cash, shop.stock, shop.due];
export const challenges = [
  { title: "Run the shop", opening, demand, target },
  {
    title: "Festival rush",
    opening: { ...opening, cash: 300 },
    demand: [1, 2, 3, 2, 2],
    target: 600,
    closedDay: 3,
  },
];

export function purchaseLimit(shop, challenge) {
  if (shop.day + 1 === challenge.closedDay) return 0;
  return Math.min(5, Math.floor(shop.cash / 60));
}

// The supplier is paid before the sale. Bills come before tomorrow's collections.
export function trade(shop, buy, credit, challenge = challenges[0]) {
  const { demand } = challenge;
  const { day, cash, stock, due } = shop;
  if (day >= demand.length || cash < 0 || !Number.isInteger(buy) || buy < 0 || buy > purchaseLimit(shop, challenge)) {
    throw new Error("Invalid purchase");
  }
  const sold = Math.min(stock + buy, demand[day]);
  const sale = sold * (credit ? 120 : 100);
  const closing = cash - buy * 60 + (credit ? 0 : sale) - 20;
  const final = day === demand.length - 1 || closing < 0;
  const next = {
    day: day + 1,
    stock: stock + buy - sold,
    cash: closing + (final ? 0 : due),
    // A sale on day 1 is outstanding on day 2 and paid as day 3 opens.
    due: (final ? due : 0) + (credit ? sale : 0),
  };
  return { next, sold, sale, closing, collected: final ? 0 : due, final };
}

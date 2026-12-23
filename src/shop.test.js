import { render, screen, fireEvent } from "@testing-library/react";
import ShopGame from "./ShopGame";
import { trade, demand, opening, target, challenges, purchaseLimit } from "./shop";

test("game is the default; an offer can be replayed and the old calculator stays available", () => {
  render(<ShopGame />);
  expect(screen.getByRole("link", {name:"Legacy mode"})).toHaveAttribute("href","#legacy");
  expect(screen.queryByText("Being Marwadi Simulator")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:/Take ₹100/}));
  expect(screen.getByRole("heading",{level:1})).toHaveTextContent("A profit, but no cash.");
  fireEvent.click(screen.getByText("Try the other deal"));
  fireEvent.click(screen.getByRole("button",{name:/Take ₹90/}));
  expect(screen.getByText(/Tomorrow’s tea is covered/)).toBeInTheDocument();
});

test("credit on day one arrives on day three, never earlier", () => {
  const day1 = trade(opening, 2, true);
  expect(day1.next).toEqual({day:1, cash:20, stock:0, due:240});
  const day2 = trade(day1.next, 0, false);
  expect(day2.closing).toBe(0);
  expect(day2.next).toEqual({day:2, cash:240, stock:0, due:0});
  const day3 = trade(day2.next, 4, true);
  expect(day3.final).toBe(true);
  expect(day3.closing).toBe(-20);
  expect(day3.next.stock).toBe(1);
});

test("a bill comes before tomorrow’s collection; unsold stock carries over", () => {
  const day = trade({ ...opening, cash:180, due:120 },3,true);
  expect(day.next).toEqual({day:1, cash:-20, stock:1, due:360});
  expect(day.final).toBe(true);
  expect(() => trade(opening,3,false)).toThrow();
  const surplus = trade({...opening,cash:200},3,false);
  expect(trade(surplus.next,0,false).sale).toBe(100);
});

test("cash sales can hit the target, but a late invoice doesn't count as cash", () => {
  const play = credit => demand.reduce((shop,n,i) => trade(shop,n,credit && i === 4).next, opening);
  expect(play(false).cash).toBe(460);
  expect(play(false).cash).toBeGreaterThanOrEqual(target);
  expect(play(true)).toEqual({day:5,cash:260,stock:0,due:240});
});

test("festival stock can be bought ahead but not on the day the supplier closes", () => {
  const festival = challenges[1];
  const sell = (shop, count) => trade(shop, count, false, festival).next;
  const afterDay1 = sell(festival.opening, 1);
  const day3 = sell(afterDay1, 5);
  expect(day3.stock).toBe(3);
  expect(purchaseLimit(day3, festival)).toBe(0);
  expect(() => sell(day3, 1)).toThrow("Invalid purchase");
  const day4 = sell(day3, 0);
  expect(day4.stock).toBe(0);
  expect(sell(sell(day4, 2), 2).cash).toBe(festival.target);
  const empty = sell(afterDay1, 2);
  expect(trade(empty, 0, false, festival).sold).toBe(0);
});

test("a win opens the new round; restart resets purchases and keeps the festival", () => {
  render(<ShopGame />);
  const click = name => fireEvent.click(screen.getByRole("button", {name}));
  click(/Skip to/);
  for (const [day, order] of demand.entries()) {
    for (let n=0; n<order; n++) click(/Buy one more/);
    click(/₹\d+ now/);
    if (day < demand.length - 1) click(/Open day/);
  }
  click(/Next round: Festival/);
  click(/Buy one more/);
  click(/Restart round/);
  expect(screen.getByRole("heading", {level:1})).toHaveTextContent("Festival rush");
  expect(screen.getByRole("button", {name:/Buy one less/})).toBeDisabled();
  expect(screen.getByText("₹300")).toBeInTheDocument();
});

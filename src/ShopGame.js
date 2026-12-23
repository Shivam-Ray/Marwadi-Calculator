import React, { useEffect, useRef, useState } from "react";
import { balance, challenges, lessons, purchaseLimit, trade } from "./shop";
import "./shop.css";

const Legacy = React.lazy(() => import("./App"));
const money = value => (value < 0 ? "−" : "") + "₹" + Math.abs(value);
const isLegacy = () => window.location.hash === "#legacy";

function Register({ labels, values, previous }) {
  return <div className="register" role="region" aria-label="Shop ledger">
    <img src="/kirana.webp" width="1248" height="832" alt="The shopkeeper at a kirana counter with a brass scale and jars of biscuits" />
    <dl aria-live="polite" aria-atomic="true">
      {values.map((value,i) => {
        const change = value - previous[i];
        const format = n => /bags|packs/i.test(labels[i]) ? n : money(n);
        return <div key={labels[i]}>
          <dt>{labels[i]}</dt>
          <dd key={value}>{format(value)}
            {change !== 0 && <span aria-label={"Change " + change}>{change > 0 ? "+" : "−"}{format(Math.abs(change))}</span>}
          </dd>
        </div>;
      })}
    </dl>
  </div>;
}

function Quiz({ lesson, answer, choose, next }) {
  const picked = lesson.options[answer];
  if (picked) return <>
    <strong className={answer === lesson.best ? "stamp" : "stamp risk"}>{lesson.term}</strong>
    <h1 tabIndex={-1}>{picked[2]}</h1>
    <p>{picked[3]}</p>
    <div className="choice-row">
      <button className="primary" onClick={next}>{lesson === lessons.at(-1) ? "Run the shop" : "Next round"} →</button>
      <button className="text-button" onClick={() => choose(null)}>Try the other deal</button>
    </div>
  </>;
  return <>
    <h1 tabIndex={-1}>{lesson.title}</h1>
    <p>{lesson.story}</p>
    <h2>{lesson.question}</h2>
    <div className="choice-row">
      {lesson.options.map(([label], i) =>
        <button className="deal" key={label} onClick={() => choose(i)}>
          <b>{i ? "B" : "A"}</b>{label}<span aria-hidden>↗</span>
        </button>
      )}
    </div>
  </>;
}

function initialStage() {
  const params = new URLSearchParams(window.location.search);
  const challenge = Number(params.get("challenge")) - 1;
  if (challenges[challenge]) return lessons.length + challenge;
  const practice = Number(params.get("practice")) - 1;
  return lessons[practice] ? practice : 0;
}

function Game() {
  const [round, setRound] = useState(initialStage);
  const [answer, setAnswer] = useState(null);
  const challengeIndex = round - lessons.length;
  const challenge = challenges[challengeIndex];
  const [shop, setShop] = useState(() => challenge?.opening);
  const [buy, setBuy] = useState(0);
  const [receipt, setReceipt] = useState(null);
  const lesson = lessons[round];
  const panel = useRef(null);
  const screen = lesson ? round + ":" + answer : round + ":" + shop.day + ":" + !!receipt;
  const previous = useRef(screen);
  useEffect(() => {
    if (screen !== previous.current) {
      previous.current = screen;
      panel.current.querySelector("h1").focus({preventScroll:true});
      panel.current.closest(".counter").scrollIntoView?.({block:"nearest"});
    }
  }, [screen]);

  function start(stage) {
    setBuy(0);
    setRound(stage);
    setAnswer(null);
    setShop(challenges[stage - lessons.length]?.opening);
    setReceipt(null);
  }

  function advance() {
    setBuy(0);
    if (receipt.final) {
      const nextRound = receipt.closing >= challenge.target && challenges[challengeIndex + 1];
      start(nextRound ? round + 1 : round);
    } else {
      setShop(receipt.next);
      setReceipt(null);
    }
  }

  const steps = lesson ? lessons : challenge.demand;
  const labels = lesson ? lesson.labels : ["Cash in till", "Tea packs", "Owed to you"];
  const before = lesson ? lesson.start : balance(shop);
  const values = lesson ? lesson.options[answer]?.[1] || before :
    receipt ? [receipt.closing, receipt.next.stock, balance(shop)[2] + (receipt.credit ? receipt.sale : 0)] : before;
  return <main className="kirana">
    <div className="counter">
      <Register labels={labels} values={values} previous={before} />
      <div ref={panel} className="order">
        <div className="round-line">
          {lesson ? "Practice " + (round+1) + "/" + steps.length + " · New deal" :
            "Round " + (challengeIndex+1) + " · Day " + (shop.day+1) + "/" + steps.length}
          <div aria-hidden="true">{steps.map((_,i) => <i key={i} className={i <= (lesson ? round : shop.day) ? "marked" : ""}/>)}</div>
        </div>
        <div key={screen} className="paper">
          {lesson ? <Quiz lesson={lesson} answer={answer} choose={setAnswer} next={() => start(round+1)} /> :
            <Trading shop={shop} buy={buy} setBuy={setBuy} receipt={receipt} challenge={challenge} nextChallenge={challenges[challengeIndex+1]}
              play={(buy,credit) => setReceipt({...trade(shop,buy,credit,challenge),buy,credit})}
              advance={advance} />}
        </div>
      </div>
    </div>
    <footer>
      {lesson ? <button onClick={() => start(lessons.length)}>Skip to the 5-day challenge →</button> :
        <button onClick={() => start(0)}>↺ Back to practice</button>}
      {(round > 0 || answer !== null) && <button onClick={() => start(lesson ? 0 : round)}>↺ Restart {lesson ? "practice" : "round"}</button>}
    </footer>
  </main>;
}

export default function ShopGame() {
  const [legacy, setLegacy] = useState(isLegacy);
  const [visited, setVisited] = useState(legacy);
  useEffect(() => {
    function sync() {
      setLegacy(isLegacy());
      if (isLegacy()) setVisited(true);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    document.title = legacy ? "Being Marwadi Simulator · Legacy" : "Paisa Ghumao, Dhanda Banao";
  }, [legacy]);
  return <>
    <header className="shop-header">
      <div>
        <strong>Paisa Ghumao<span>Dhanda Banao</span></strong>
        <nav aria-label="Choose mode">
          <a href="#game" aria-current={!legacy ? "page" : undefined}>Shop game</a>
          <a href="#legacy" aria-current={legacy ? "page" : undefined}>Legacy mode</a>
        </nav>
      </div>
    </header>
    <div hidden={legacy}><Game /></div>
    {visited && <div hidden={!legacy}>
      <React.Suspense fallback={<p role="status">Opening the original simulator…</p>}>
        <Legacy />
      </React.Suspense>
    </div>}
  </>;
}

function Trading({ shop, buy, setBuy, receipt, play, advance, challenge, nextChallenge }) {
  const { demand, target, closedDay } = challenge;
  const max = purchaseLimit(shop, challenge);
  const day = shop.day + 1;
  const closed = day === closedDay;
  const reserve = closedDay && demand[closedDay - 1];
  const orders = demand[shop.day];
  const sold = Math.min(shop.stock + buy, orders);
  if (receipt) {
    const { next, sold, sale, closing, collected, final, credit, buy } = receipt;
    const won = closing >= target;
    const owed = balance(next)[2];
    const title = closing < 0 ? "Can’t pay the bill." : final ? (won ? "Target reached!" : "Below target.") : "Day " + next.day + " closed.";
    const nextRound = final && won && nextChallenge;
    const reminder = day + 1 === closedDay ? "Supplier closed tomorrow. Orders: " + reserve + " packs. " :
      closed && sold < orders ? "You missed " + (orders - sold) + (orders - sold === 1 ? " sale" : " sales") + " today. " : "";
    return <>
      <h1 tabIndex={-1}>{title}</h1>
      <dl className="receipt">
        <div><dt>Opening till</dt><dd>{money(shop.cash)}</dd></div>
        <div><dt>Bought {buy} {buy === 1 ? "pack" : "packs"}</dt><dd>−{money(60 * buy)}</dd></div>
        <div><dt>Sold {sold} {credit ? "on credit" : "for cash"}</dt><dd>{credit ? money(sale) + " later" : "+" + money(sale)}</dd></div>
        <div><dt>Daily bill</dt><dd>−₹20</dd></div>
        <div><dt>Closing balance</dt><dd>{money(closing)}</dd></div>
      </dl>
      <p>{final ? closing < 0 ? "You ran out of cash before collections. Keep ₹20 aside or sell for cash." :
        "You finished with " + money(closing) + " against a ₹" + target + " target. " + (nextRound ? "Next: a fresh till and a supplier who closes for the festival." :
          won ? "You kept the shop open through the festival!" : owed || next.stock ? "Unpaid tabs and leftover stock don’t count as cash." :
          closedDay ? "Next time, save three packs for day 3." : "Try selling on credit early, then switch to cash.") :
        reminder +
        (collected ? money(collected) + " arrives tomorrow morning. " : "") +
        "You’ll start day " + (next.day + 1) + " with " + money(next.cash) + " and " + next.stock + (next.stock === 1 ? " spare pack." : " spare packs.")}</p>
      <button className="primary" onClick={advance}>{nextRound ? "Next round: " + nextRound.title : final ? "Play again" : "Open day " + (next.day + 1)} →</button>
    </>;
  }
  return <>
    <h1 tabIndex={-1}>{challenge.title}</h1>
    <p>Goal: <b>₹{target} cash by day 5.</b> Bills: ₹20 a day.<br/>Today’s order: <b>{orders} {orders === 1 ? "pack" : "packs"}</b> of tea.</p>
    {day < closedDay && <aside className="festival">Supplier closed on day {closedDay}. Save {reserve} packs.</aside>}
    {closed ? <aside className="festival">Supplier closed today. You have {shop.stock} {shop.stock === 1 ? "pack" : "packs"} to sell.</aside> : <div className="buy">
      <span>Buy at ₹60 each<strong aria-live="polite">{buy} for {money(buy * 60)}</strong></span>
      <button aria-label="Buy one less" disabled={!buy} onClick={() => setBuy(buy-1)}>−</button>
      <button aria-label="Buy one more" disabled={buy >= max} onClick={() => setBuy(buy+1)}>+</button>
    </div>}
    {day < closedDay && <small aria-live="polite">Stock after sale: {shop.stock + buy - sold} of {reserve} needed</small>}
    {shop.due > 0 && <small>Customers pay you {money(shop.due)} tomorrow.</small>}
    <h2>{sold ? "Sell " + sold + (sold === 1 ? " pack" : " packs") + " for…" :
      closed ? "No tea left. Restock tomorrow." : max ? "Press + to buy tea, then choose a deal." : "Not enough cash for a pack."}</h2>
    <div className="choice-row">
      {sold ? <>
        <button className="deal" onClick={() => play(buy,false)}>{money(sold*100)} now</button>
        <button className="deal" onClick={() => play(buy,true)}>{money(sold*120)} in two days</button>
      </> : <button className="deal" onClick={() => play(0,false)}>Skip sales & pay ₹20</button>}
    </div>
  </>;
}

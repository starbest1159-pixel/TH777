import {ChangeDetectionStrategy, Component, signal, computed} from '@angular/core';
import {FormsModule} from '@angular/forms';

interface BetItem {
  id: number;
  type: string;
  number: string;
  rate: number;
  amount: number;
  duplicate: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  balance = signal<number>(180.98);
  isSidebarOpen = signal<boolean>(false);
  
  lotteryType = signal<string>('หวยรัฐบาล');
  currentNumber = signal<string>('');
  betAmount = signal<number | null>(null);
  
  betItems = signal<BetItem[]>([
    { id: 1, number: '952', type: '3 ตัวบน', rate: 850, amount: 5, duplicate: 3250 },
    { id: 2, number: '529', type: '3 ตัวบน', rate: 850, amount: 5, duplicate: 3750 },
    { id: 3, number: '295', type: '3 ตัวบน', rate: 850, amount: 5, duplicate: 3750 },
    { id: 4, number: '238', type: '3 ตัวบน', rate: 850, amount: 5, duplicate: 3750 },
    { id: 5, number: '592', type: '3 ตัวบน', rate: 850, amount: 5, duplicate: 3750 },
  ]);

  totalBet = computed(() => {
    return this.betItems().reduce((sum, item) => sum + item.amount, 0);
  });

  toggleSidebar() {
    this.isSidebarOpen.update(v => !v);
  }

  pressKey(num: string) {
    if (this.currentNumber().length < 3) {
      this.currentNumber.update(n => n + num);
    }
  }

  clearKey() {
    this.currentNumber.set('');
  }

  delKey() {
    this.currentNumber.update(n => n.slice(0, -1));
  }

  setAmount(amount: number) {
    this.betAmount.set(amount);
  }

  addBet() {
    const num = this.currentNumber();
    const amount = this.betAmount();

    if (!num) {
      alert('กรุณากรอกเลข');
      return;
    }
    if (!amount || amount <= 0) {
      alert('กรุณากรอกจำนวนเงิน');
      return;
    }

    const type = num.length === 3 ? '3 ตัวบน' : '2 ตัวบน';
    const rate = num.length === 3 ? 850 : 70;

    const newItem: BetItem = {
      id: Date.now(),
      number: num,
      type: type,
      rate: rate,
      amount: amount,
      duplicate: 0
    };

    this.betItems.update(items => [...items, newItem]);
    this.clearKey();
    this.betAmount.set(null);
  }

  deleteBet(id: number) {
    this.betItems.update(items => items.filter(item => item.id !== id));
  }

  clearAll() {
    this.betItems.set([]);
  }

  submitBet() {
    const total = this.totalBet();
    if (this.betItems().length === 0) {
      alert('ไม่มีรายการแทง');
      return;
    }
    if (total > this.balance()) {
      alert('เครดิตไม่เพียงพอ');
      return;
    }

    alert(`ส่งโพยสำเร็จ!\nยอดแทง: ${total.toFixed(2)} บาท`);
    this.balance.update(b => b - total);
    this.clearAll();
  }
}

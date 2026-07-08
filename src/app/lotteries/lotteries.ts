/* eslint-disable */
import { ChangeDetectionStrategy, Component, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../core/services/api.service';

@Component({
  selector: 'app-lotteries',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">จัดการหวย & งวด</h1>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">เปิด-ปิดรับแทง กำหนดวงเงินจำกัด และตรวจสอบยอดสะสมเรียลไทม์</p>
        </div>
        <button 
          (click)="isAddModalOpen.set(true)"
          class="flex items-center justify-center px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-medium transition-colors shadow-sm cursor-pointer border border-transparent"
        >
          <i class="bi bi-plus-circle text-base mr-2"></i>
          เปิดรับแทงงวดใหม่
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        @for (lotto of lotteries(); track lotto.id) {
          <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col group hover:shadow-md transition-shadow">
            
            <!-- Card Cover Image Header with overlay -->
            <div class="relative h-32 w-full overflow-hidden bg-slate-950">
              <img 
                [src]="lotto.thumb || 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400&auto=format&fit=crop&q=80'" 
                alt="Lottery cover" 
                class="w-full h-full object-cover opacity-70 group-hover:scale-105 transition-transform duration-500"
                referrerpolicy="no-referrer"
              >
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-900/40 to-transparent"></div>
              
              <!-- Status Badge inside image -->
              <div class="absolute top-4 right-4">
                <span 
                  [class]="lotto.status === 'open' ? 'bg-emerald-500/95 text-white border-emerald-400' : 'bg-rose-500/95 text-white border-rose-400'"
                  class="text-[11px] font-bold px-2.5 py-1 rounded-full border shadow-xs flex items-center backdrop-blur-xs"
                >
                  <span class="relative flex h-2 w-2 mr-1.5">
                    @if (lotto.status === 'open') {
                      <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white dark:bg-slate-800 opacity-75"></span>
                      <span class="relative inline-flex rounded-full h-2 w-2 bg-white dark:bg-slate-800"></span>
                    } @else {
                      <span class="relative inline-flex rounded-full h-2 w-2 bg-white dark:bg-slate-800"></span>
                    }
                  </span>
                  {{ lotto.status === 'open' ? 'เปิดรับแทง' : 'ปิดรับแทง' }}
                </span>
              </div>
            </div>

            <!-- Card Content -->
            <div class="p-6 pt-0 relative flex-1 flex flex-col bg-white dark:bg-slate-800">
              
              <!-- Floating flag icon -->
              <div class="absolute -top-6 left-6">
                <div class="w-12 h-12 rounded-full border-4 border-white bg-slate-100 dark:bg-slate-800 shadow-md flex items-center justify-center overflow-hidden">
                  @if (lotto.flagUrl) {
                    <img [src]="lotto.flagUrl" [alt]="lotto.name" class="w-full h-full object-cover" referrerpolicy="no-referrer">
                  } @else {
                    <span class="text-xl">{{ lotto.flag || '🎲' }}</span>
                  }
                </div>
              </div>

              <!-- Title & Meta -->
              <div class="mt-8 mb-4">
                <h3 class="text-lg font-black text-slate-900 dark:text-white tracking-tight">{{ lotto.name }}</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">รหัสระบบ: <span class="font-mono font-bold text-slate-700 dark:text-slate-300">#LOT-{{ lotto.id }}</span></p>
              </div>

              <!-- Metrics -->
              <div class="space-y-3 flex-1">
                <div class="flex justify-between items-center py-2 border-b border-slate-100">
                  <span class="text-xs text-slate-500 dark:text-slate-400 flex items-center">
                    <i class="bi bi-calendar3 mr-1.5 text-slate-400 text-sm"></i>งวดประจำวันที่
                  </span>
                  <span class="text-xs font-bold text-slate-900 dark:text-white">{{ lotto.period }}</span>
                </div>
                <div class="flex justify-between items-center py-2 border-b border-slate-100">
                  <span class="text-xs text-slate-500 dark:text-slate-400 flex items-center">
                    <i class="bi bi-clock-history mr-1.5 text-slate-400 text-sm"></i>เวลาปิดรับ
                  </span>
                  <span class="text-xs font-extrabold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md">{{ lotto.closeTime }}</span>
                </div>
                
                <div class="pt-3">
                  <div class="flex justify-between items-end mb-1.5">
                    <span class="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center">
                      <i class="bi bi-wallet2 mr-1.5 text-slate-400 text-sm"></i>ยอดแทงสะสม
                    </span>
                    <span class="text-base font-black text-slate-900 dark:text-white">฿{{ lotto.totalBet | number }}</span>
                  </div>
                  
                  <!-- Custom styled progress bar (no gradients, simple modern solid colors) -->
                  <div class="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50">
                    <div 
                      class="h-full rounded-full transition-all duration-500"
                      [class]="lotto.progress > 80 ? 'bg-red-500' : lotto.progress > 50 ? 'bg-amber-500' : 'bg-emerald-500'"
                      [style.width]="lotto.progress + '%'"
                    ></div>
                  </div>
                  <div class="flex justify-between items-center mt-1.5">
                    <span class="text-[10px] font-bold" [class]="lotto.progress > 80 ? 'text-red-600' : lotto.progress > 50 ? 'text-amber-600' : 'text-emerald-600'">
                      {{ lotto.progress }}% ของลิมิตที่ตั้งไว้
                    </span>
                    <span class="text-[10px] text-slate-500 dark:text-slate-400 font-medium">ลิมิต: ฿{{ lotto.limit | number }}</span>
                  </div>
                </div>
              </div>

              <!-- Quick action button -->
              <div class="mt-5 pt-4 border-t border-slate-100 flex gap-2">
                <button 
                  (click)="toggleStatus(lotto)"
                  [class]="lotto.status === 'open' ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'"
                  class="flex-1 py-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                >
                  <i [class]="lotto.status === 'open' ? 'bi bi-lock-fill mr-1.5 text-sm' : 'bi bi-unlock-fill mr-1.5 text-sm'"></i>
                  {{ lotto.status === 'open' ? 'สั่งปิดรับแทง' : 'สั่งเปิดรับแทง' }}
                </button>
              </div>

            </div>
          </div>
        }
      </div>
    </div>

    <!-- Modal: Add Lottery -->
    @if (isAddModalOpen()) {
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
        <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl max-w-md w-full overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
            <h3 class="text-lg font-bold text-slate-900 dark:text-white">เปิดรับแทงงวดใหม่</h3>
            <button (click)="isAddModalOpen.set(false)" class="text-slate-400 hover:text-slate-600 dark:text-slate-300 cursor-pointer">
              <i class="bi bi-x-lg text-lg"></i>
            </button>
          </div>
          <form (submit)="createLottery($event)" class="p-6 space-y-4">
            <div>
              <label for="lotto-name" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">ชื่อหวย *</label>
              <input id="lotto-name" type="text" [(ngModel)]="addForm.name" name="name" required class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950">
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label for="lotto-flag-url" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">ลิงก์ภาพธงชาติ</label>
                <input id="lotto-flag-url" type="text" [(ngModel)]="addForm.flagUrl" name="flagUrl" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" placeholder="https://...">
              </div>
              <div>
                <label for="lotto-thumb" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">ลิงก์ภาพหน้าปก</label>
                <input id="lotto-thumb" type="text" [(ngModel)]="addForm.thumb" name="thumb" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" placeholder="https://...">
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label for="lotto-emoji" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">สัญลักษณ์อิโมจิ</label>
                <input id="lotto-emoji" type="text" [(ngModel)]="addForm.flag" name="flag" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" placeholder="เช่น 🇹🇭 หรือ 🎲">
              </div>
              <div>
                <label for="lotto-period" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">งวดประจำวันที่</label>
                <input id="lotto-period" type="text" [(ngModel)]="addForm.period" name="period" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" placeholder="เช่น 16 มี.ค. 67">
              </div>
            </div>
            <div>
              <label for="lotto-close-time" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">เวลาปิดรับแทง</label>
              <input id="lotto-close-time" type="text" [(ngModel)]="addForm.closeTime" name="closeTime" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" placeholder="เช่น วันนี้ 18:00 น.">
            </div>
            <div>
              <label for="lotto-limit" class="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">วงเงินลิมิตผู้แทงทั้งหมด (฿)</label>
              <input id="lotto-limit" type="number" [(ngModel)]="addForm.limit" name="limit" class="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white dark:bg-slate-800 text-slate-950" min="0">
            </div>
            <div class="pt-4 flex space-x-3 justify-end border-t border-slate-100">
              <button type="button" (click)="isAddModalOpen.set(false)" class="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 dark:bg-slate-900 transition-colors cursor-pointer">ยกเลิก</button>
              <button type="submit" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-medium shadow-sm transition-colors cursor-pointer">บันทึก</button>
            </div>
          </form>
        </div>
      </div>
    }
  `
})
export class LotteriesComponent implements OnInit {
  private api = inject(ApiService);
  
  lotteries = signal<any[]>([]);
  isAddModalOpen = signal(false);

  addForm = {
    name: '',
    flag: '🎲',
    flagUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=120&h=120&fit=crop',
    thumb: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=400&auto=format&fit=crop&q=80',
    period: '20 มี.ค. 67',
    closeTime: 'วันนี้ 18:00 น.',
    limit: 500000
  };

  ngOnInit() {
    this.loadLotteries();
  }

  loadLotteries() {
    this.api.get<any[]>('lotteries').subscribe({
      next: (data) => this.lotteries.set(data),
      error: (err) => console.error('Error fetching lotteries:', err)
    });
  }

  toggleStatus(lotto: any) {
    const nextStatus = lotto.status === 'open' ? 'closed' : 'open';
    this.api.put<any>(`lotteries/${lotto.id}`, { status: nextStatus }).subscribe({
      next: () => {
        this.loadLotteries();
      },
      error: (err) => console.error('Error updating status:', err)
    });
  }

  createLottery(event: Event) {
    event.preventDefault();
    if (!this.addForm.name) return;

    this.api.post<any>('lotteries', this.addForm).subscribe({
      next: () => {
        this.isAddModalOpen.set(false);
        this.loadLotteries();
      },
      error: (err) => console.error('Error creating lottery:', err)
    });
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
import { ChangeDetectionStrategy, Component, signal, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ApiService } from '../core/services/api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 animate-[fade-in_0.3s_ease]">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">ภาพรวมระบบ</h1>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">ระบบควบคุมสมาชิก รายงานธุรกรรมฝากถอน และข้อมูลกำไรสุทธิ</p>
        </div>
        <div class="text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 dark:bg-slate-800 px-3 py-1.5 rounded-lg flex items-center transition-colors">
          <i class="bi bi-clock-history mr-1.5 text-slate-400 dark:text-slate-500 dark:text-slate-400"></i>ข้อมูลล่าสุด: {{ lastUpdated() }}
        </div>
      </div>

      <!-- Stats Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <!-- Card 1 -->
        <div class="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm flex flex-col justify-between transition-colors">
          <div class="flex items-center justify-between mb-4">
            <div class="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <i class="bi bi-wallet2 text-lg"></i>
            </div>
            <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">+12.5%</span>
          </div>
          <div>
            <p class="text-xs font-semibold text-slate-400 dark:text-slate-500 dark:text-slate-400 mb-1">ยอดแทงรวมวันนี้</p>
            <h3 class="text-2xl font-black text-slate-900 dark:text-white tracking-tight">฿{{ stats().totalBets | number:'1.2-2' }}</h3>
          </div>
        </div>

        <!-- Card 2 -->
        <div class="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm flex flex-col justify-between transition-colors">
          <div class="flex items-center justify-between mb-4">
            <div class="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
              <i class="bi bi-gift-fill text-lg"></i>
            </div>
            <span class="text-xs font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30 px-2 py-0.5 rounded-full">+5.2%</span>
          </div>
          <div>
            <p class="text-xs font-semibold text-slate-400 dark:text-slate-500 dark:text-slate-400 mb-1">ยอดจ่ายรางวัล</p>
            <h3 class="text-2xl font-black text-slate-900 dark:text-white tracking-tight">฿{{ stats().payouts | number:'1.2-2' }}</h3>
          </div>
        </div>

        <!-- Card 3 -->
        <div class="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm flex flex-col justify-between transition-colors">
          <div class="flex items-center justify-between mb-4">
            <div class="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <i class="bi bi-graph-up-arrow text-lg"></i>
            </div>
            <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">+18.3%</span>
          </div>
          <div>
            <p class="text-xs font-semibold text-slate-400 dark:text-slate-500 dark:text-slate-400 mb-1">กำไรสุทธิ</p>
            <h3 class="text-2xl font-black text-slate-900 dark:text-white tracking-tight">฿{{ stats().profit | number:'1.2-2' }}</h3>
          </div>
        </div>

        <!-- Card 4 -->
        <div class="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm flex flex-col justify-between transition-colors">
          <div class="flex items-center justify-between mb-4">
            <div class="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <i class="bi bi-people-fill text-lg"></i>
            </div>
            <span class="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">+5</span>
          </div>
          <div>
            <p class="text-xs font-semibold text-slate-400 dark:text-slate-500 dark:text-slate-400 mb-1">จำนวนสมาชิกทั้งหมด</p>
            <h3 class="text-2xl font-black text-slate-900 dark:text-white tracking-tight">{{ stats().totalMembers | number }} คน</h3>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Active Lotteries -->
        <div class="lg:col-span-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col transition-colors">
          <div class="px-6 py-4 border-b border-slate-200 dark:border-slate-700 dark:border-slate-700 flex items-center justify-between">
            <h2 class="text-base font-bold text-slate-900 dark:text-white flex items-center">
              <i class="bi bi-fire text-amber-500 mr-2"></i>หวยที่เปิดรับแทงขณะนี้
            </h2>
          </div>
          <div class="divide-y divide-slate-100 dark:divide-slate-700 flex-1">
            @for (lotto of activeLotteries(); track lotto.id) {
              <div class="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-700/50 transition-colors">
                <div class="flex items-center space-x-4">
                  <div class="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-700 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 dark:bg-slate-900 shadow-sm shrink-0 overflow-hidden flex items-center justify-center">
                    @if (lotto.flagUrl) {
                      <img [src]="lotto.flagUrl" [alt]="lotto.name" class="w-full h-full object-cover" referrerpolicy="no-referrer">
                    } @else {
                      <span class="text-xl">{{ lotto.flag || '🎲' }}</span>
                    }
                  </div>
                  <div>
                    <h4 class="text-base font-black text-slate-900 dark:text-white tracking-tight">{{ lotto.name }}</h4>
                    <p class="text-xs text-slate-500 dark:text-slate-400 flex items-center mt-0.5">
                      <i class="bi bi-hash mr-1"></i>LOT-{{ lotto.id }} • งวดวันที่ {{ lotto.period }}
                    </p>
                  </div>
                </div>
                <div class="text-left sm:text-right flex flex-col sm:items-end w-full sm:w-auto">
                  <div class="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center">
                    <i class="bi bi-clock-history text-rose-500 mr-1.5 text-sm"></i>ปิดรับแทง: <span class="text-rose-600 dark:text-rose-400 font-extrabold ml-1 bg-rose-50 dark:bg-rose-900/30 px-1.5 py-0.5 rounded">{{ lotto.closeTime }}</span>
                  </div>
                  <div class="w-full sm:w-40 h-2 bg-slate-100 dark:bg-slate-800 dark:bg-slate-700 rounded-full overflow-hidden mb-1.5 border border-slate-200/50 dark:border-slate-600">
                    <div 
                      class="h-full rounded-full transition-all duration-500" 
                      [class]="lotto.progress > 80 ? 'bg-red-500' : lotto.progress > 50 ? 'bg-amber-500' : 'bg-emerald-500'"
                      [style.width]="lotto.progress + '%'"
                    ></div>
                  </div>
                  <div class="text-[10px] text-slate-500 dark:text-slate-400 font-bold">
                    ยอดแทงสะสม: <span class="text-slate-900 dark:text-white font-black">฿{{ lotto.totalBet | number }}</span> ({{ lotto.progress }}%)
                  </div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Recent Activity -->
        <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col transition-colors">
          <div class="px-6 py-4 border-b border-slate-200 dark:border-slate-700 dark:border-slate-700">
            <h2 class="text-lg font-semibold text-slate-900 dark:text-white">รายการเคลื่อนไหวล่าสุด</h2>
          </div>
          <div class="flex-1 p-6 overflow-y-auto max-h-[360px]">
            <div class="space-y-6">
              @for (activity of recentActivities(); track activity.id; let isLast = $last) {
                <div class="flex space-x-3">
                  <div class="relative mt-1">
                    <div class="w-2.5 h-2.5 rounded-full" [class]="activity.colorClass"></div>
                    @if (!isLast) {
                      <div class="absolute top-3.5 bottom-[-24px] left-1/2 -translate-x-1/2 w-0.5 bg-slate-100 dark:bg-slate-800 dark:bg-slate-700"></div>
                    }
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ activity.title }}</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400 truncate">{{ activity.description }}</p>
                    <p class="text-[10px] text-slate-400 dark:text-slate-500 dark:text-slate-400 mt-0.5">{{ activity.time }}</p>
                  </div>
                  <div class="text-sm font-bold" [class]="activity.amountClass">{{ activity.amount }}</div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);

  lastUpdated = signal<string>('กำลังโหลด...');
  stats = signal<any>({
    totalBets: 0,
    payouts: 0,
    profit: 0,
    totalMembers: 0
  });

  activeLotteries = signal<any[]>([]);
  recentActivities = signal<any[]>([]);

  ngOnInit() {
    this.loadDashboardData();
  }

  loadDashboardData() {
    // 1. Fetch live metadata stats
    this.api.get<any>('dashboard/stats').subscribe({
      next: (res) => {
        this.stats.set({
          totalBets: res.todayBets || 0,
          payouts: res.totalPayout || 0,
          profit: res.netProfit || 0,
          totalMembers: res.totalUsers || 0
        });
        this.recentActivities.set(res.recentActivities || []);
        this.lastUpdated.set(new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.');
      },
      error: (err) => console.error('Error fetching dashboard stats:', err)
    });

    // 2. Fetch lotteries
    this.api.get<any[]>('lotteries').subscribe({
      next: (res) => {
        // filter active only
        const active = res.filter(l => l.status === 'open');
        this.activeLotteries.set(active);
      },
      error: (err) => console.error('Error fetching dashboard lotteries:', err)
    });
  }
}

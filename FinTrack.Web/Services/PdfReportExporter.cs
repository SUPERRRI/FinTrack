using FinTrack.Web.ViewModels;
using FinTrack.Web.Models;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace FinTrack.Web.Services;

public sealed class PdfReportExporter
{
    public byte[] Export(FinancialReportViewModel report)
    {
        QuestPDF.Settings.License = LicenseType.Community;
        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(32);
                page.DefaultTextStyle(x => x.FontSize(9));
                page.Header().Column(column =>
                {
                    column.Item().Text("fintrack.").FontSize(22).Bold().FontColor("#6258D9");
                    column.Item().Text("LAPORAN KEUANGAN").FontSize(13).Bold();
                    column.Item().Text($"Periode {report.DateFrom:dd MMMM yyyy} - {report.DateTo:dd MMMM yyyy}");
                });
                page.Content().PaddingVertical(18).Column(column =>
                {
                    column.Spacing(12);
                    column.Item().Row(row =>
                    {
                        SummaryCard(row, "Pemasukan", report.Income);
                        SummaryCard(row, "Pengeluaran", report.Expense);
                        SummaryCard(row, "Arus Kas Bersih", report.NetCashFlow);
                    });
                    column.Item().Text("Ringkasan Arus Kas Bulanan").FontSize(12).Bold();
                    if (report.MonthlyCashFlow.Count > 0)
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c => { c.RelativeColumn(2); c.RelativeColumn(2); c.RelativeColumn(2); });
                            table.Header(h =>
                            {
                                h.Cell().Element(Header).Text("Bulan");
                                h.Cell().Element(Header).AlignRight().Text("Pemasukan");
                                h.Cell().Element(Header).AlignRight().Text("Pengeluaran");
                            });
                            foreach (var item in report.MonthlyCashFlow)
                            {
                                table.Cell().Element(Cell).Text(item.Label);
                                table.Cell().Element(Cell).AlignRight().Text(item.Income.ToString("N0"));
                                table.Cell().Element(Cell).AlignRight().Text(item.Expense.ToString("N0"));
                            }
                        });
                    column.Item().Text("Analisis Pengeluaran per Kategori").FontSize(12).Bold();
                    if (report.ExpenseCategories.Count == 0)
                        column.Item().Text("Tidak ada pengeluaran pada periode ini.");
                    else
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c => { c.RelativeColumn(3); c.RelativeColumn(2); c.RelativeColumn(1); });
                            table.Header(h =>
                            {
                                h.Cell().Element(Header).Text("Kategori");
                                h.Cell().Element(Header).AlignRight().Text("Nominal");
                                h.Cell().Element(Header).AlignRight().Text("%");
                            });
                            foreach (var item in report.ExpenseCategories)
                            {
                                table.Cell().Element(Cell).Text(item.Name);
                                table.Cell().Element(Cell).AlignRight().Text(item.Amount.ToString("N0"));
                                table.Cell().Element(Cell).AlignRight().Text($"{item.Percentage:N1}%");
                            }
                        });
                    column.Item().Text("Riwayat Transaksi").FontSize(12).Bold();
                    if (report.Transactions.Count == 0)
                        column.Item().Text("Tidak ada transaksi pada periode ini.");
                    else
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c =>
                            {
                                c.RelativeColumn(1.2f); c.RelativeColumn(2.4f); c.RelativeColumn(1.5f);
                                c.RelativeColumn(1.1f); c.RelativeColumn(1.4f);
                            });
                            table.Header(h =>
                            {
                                h.Cell().Element(Header).Text("Tanggal");
                                h.Cell().Element(Header).Text("Transaksi");
                                h.Cell().Element(Header).Text("Kategori");
                                h.Cell().Element(Header).Text("Jenis");
                                h.Cell().Element(Header).AlignRight().Text("Nominal");
                            });
                            foreach (var item in report.Transactions)
                            {
                                table.Cell().Element(Cell).Text(item.Date.ToString("dd/MM/yy"));
                                table.Cell().Element(Cell).Text(item.Name);
                                table.Cell().Element(Cell).Text(item.Category);
                                table.Cell().Element(Cell).Text(item.Type == TransactionType.Income ? "Masuk" : "Keluar");
                                table.Cell().Element(Cell).AlignRight().Text(item.Amount.ToString("N0"));
                            }
                        });
                    column.Item().Text("Saldo Rekening Saat Ini").FontSize(12).Bold();
                    if (report.WalletBalances.Count > 0)
                        column.Item().Table(table =>
                        {
                            table.ColumnsDefinition(c => { c.RelativeColumn(3); c.RelativeColumn(2); });
                            table.Header(h =>
                            {
                                h.Cell().Element(Header).Text("Rekening");
                                h.Cell().Element(Header).AlignRight().Text("Saldo");
                            });
                            foreach (var item in report.WalletBalances)
                            {
                                table.Cell().Element(Cell).Text(item.Name);
                                table.Cell().Element(Cell).AlignRight().Text(item.Balance.ToString("N0"));
                            }
                        });
                    column.Item().Text($"Total saldo rekening: Rp {report.TotalBalance:N0}").Bold();
                    column.Item().Text("Catatan: transfer antar rekening dan kontribusi target tabungan tidak dihitung sebagai pemasukan atau pengeluaran.").FontSize(8).FontColor("#666666");
                });
                page.Footer().AlignCenter().Text("FinTrack • Laporan dibuat secara otomatis").FontSize(8).FontColor("#777777");
            });
        }).GeneratePdf();
    }

    private static void SummaryCard(RowDescriptor row, string label, decimal value)
    {
        row.RelativeItem().Border(1).BorderColor("#E5E7EB").Padding(8).Column(c =>
        {
            c.Item().Text(label).FontSize(8).FontColor("#666666");
            c.Item().Text($"Rp {value:N0}").Bold().FontSize(11);
        });
    }
    private static IContainer Header(IContainer c) => c.Background("#EEEDFF").Padding(5).DefaultTextStyle(x => x.Bold());
    private static IContainer Cell(IContainer c) => c.BorderBottom(1).BorderColor("#E5E7EB").Padding(4);
}

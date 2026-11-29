using ClosedXML.Excel;
using FinTrack.Web.ViewModels;

namespace FinTrack.Web.Services;

public sealed class ExcelReportExporter
{
    public byte[] Export(FinancialReportViewModel report)
    {
        using var workbook = new XLWorkbook();
        var summary = workbook.Worksheets.Add("Ringkasan");
        summary.Cell("A1").Value = "FINTRACK - LAPORAN KEUANGAN";
        summary.Range("A1:B1").Merge();
        summary.Cell("A2").Value = "Periode";
        summary.Cell("B2").Value = $"{report.DateFrom:dd MMM yyyy} - {report.DateTo:dd MMM yyyy}";
        summary.Cell("A4").Value = "Total Pemasukan"; summary.Cell("B4").Value = report.Income;
        summary.Cell("A5").Value = "Total Pengeluaran"; summary.Cell("B5").Value = report.Expense;
        summary.Cell("A6").Value = "Arus Kas Bersih"; summary.Cell("B6").Value = report.NetCashFlow;
        summary.Cell("A7").Value = "Total Saldo Rekening"; summary.Cell("B7").Value = report.TotalBalance;
        summary.Cell("A8").Value = "Jumlah Transaksi"; summary.Cell("B8").Value = report.TransactionCount;
        summary.Range("A1:B1").Style.Font.Bold = true;
        summary.Range("A4:A7").Style.Font.Bold = true;
        summary.Column(1).Width = 28; summary.Column(2).Width = 24;
        summary.Range("B4:B7").Style.NumberFormat.Format = "\"Rp\" #,##0.00";

        var tx = workbook.Worksheets.Add("Transaksi");
        var headers = new[] { "Tanggal", "Nama Transaksi", "Kategori", "Rekening", "Jenis", "Nominal" };
        for (var i = 0; i < headers.Length; i++) tx.Cell(1, i + 1).Value = headers[i];
        var row = 2;
        foreach (var item in report.Transactions)
        {
            tx.Cell(row, 1).Value = item.Date.ToDateTime(TimeOnly.MinValue);
            tx.Cell(row, 2).Value = item.Name; tx.Cell(row, 3).Value = item.Category;
            tx.Cell(row, 4).Value = item.Wallet; tx.Cell(row, 5).Value = item.Type.ToString();
            tx.Cell(row, 6).Value = item.Amount; row++;
        }
        StyleTable(tx, headers.Length, row - 1);
        tx.Column(1).Style.DateFormat.Format = "dd mmm yyyy";
        tx.Column(6).Style.NumberFormat.Format = "\"Rp\" #,##0.00";
        tx.Columns().AdjustToContents();

        var cash = workbook.Worksheets.Add("Arus Kas");
        cash.Cell(1, 1).Value = "Bulan"; cash.Cell(1, 2).Value = "Pemasukan"; cash.Cell(1, 3).Value = "Pengeluaran";
        row = 2;
        foreach (var item in report.MonthlyCashFlow)
        {
            cash.Cell(row, 1).Value = item.Label; cash.Cell(row, 2).Value = item.Income;
            cash.Cell(row, 3).Value = item.Expense; row++;
        }
        StyleTable(cash, 3, row - 1);
        cash.Columns().AdjustToContents();
        cash.RangeUsed()?.Columns(2, 3).Style.NumberFormat.Format = "\"Rp\" #,##0.00";

        var categories = workbook.Worksheets.Add("Kategori");
        categories.Cell(1, 1).Value = "Kategori"; categories.Cell(1, 2).Value = "Jumlah Transaksi";
        categories.Cell(1, 3).Value = "Total Pengeluaran"; categories.Cell(1, 4).Value = "Persentase";
        row = 2;
        foreach (var item in report.ExpenseCategories)
        {
            categories.Cell(row, 1).Value = item.Name; categories.Cell(row, 2).Value = item.Count;
            categories.Cell(row, 3).Value = item.Amount; categories.Cell(row, 4).Value = item.Percentage / 100m; row++;
        }
        StyleTable(categories, 4, row - 1);
        categories.Column(3).Style.NumberFormat.Format = "\"Rp\" #,##0.00";
        categories.Column(4).Style.NumberFormat.Format = "0.0%";
        categories.Columns().AdjustToContents();

        var wallet = workbook.Worksheets.Add("Saldo Rekening");
        wallet.Cell(1, 1).Value = "Rekening"; wallet.Cell(1, 2).Value = "Jenis"; wallet.Cell(1, 3).Value = "Saldo";
        row = 2;
        foreach (var item in report.WalletBalances)
        {
            wallet.Cell(row, 1).Value = item.Name; wallet.Cell(row, 2).Value = item.Type.ToString();
            wallet.Cell(row, 3).Value = item.Balance; row++;
        }
        StyleTable(wallet, 3, row - 1);
        wallet.Column(3).Style.NumberFormat.Format = "\"Rp\" #,##0.00";
        wallet.Columns().AdjustToContents();

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        return stream.ToArray();
    }

    private static void StyleTable(IXLWorksheet sheet, int columns, int lastRow)
    {
        sheet.Range(1, 1, 1, columns).Style.Font.Bold = true;
        sheet.Range(1, 1, 1, columns).Style.Fill.BackgroundColor = XLColor.FromHtml("#E9E8FF");
        if (lastRow > 1) sheet.Range(1, 1, lastRow, columns).SetAutoFilter();
        sheet.SheetView.FreezeRows(1);
    }
}

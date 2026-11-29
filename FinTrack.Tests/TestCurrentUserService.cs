using FinTrack.Web.Services;

namespace FinTrack.Tests;

internal sealed class TestCurrentUserService : ICurrentUserService
{
    public string? UserId { get; set; }
}

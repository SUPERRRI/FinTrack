FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["FinTrack.Web/FinTrack.Web.csproj", "FinTrack.Web/"]
RUN dotnet restore "FinTrack.Web/FinTrack.Web.csproj"

COPY ["FinTrack.Web/", "FinTrack.Web/"]
WORKDIR "/src/FinTrack.Web"
RUN dotnet publish "FinTrack.Web.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
EXPOSE 8080

COPY --from=build /app/publish .
RUN mkdir -p /app/wwwroot/uploads/avatars

ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://0.0.0.0:${PORT:-8080} dotnet FinTrack.Web.dll"]

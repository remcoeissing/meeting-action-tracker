using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.Sqlite;

namespace MeetingActionTracker.Api;

public sealed class ApiException(int status, string message) : Exception(message)
{
    public int Status { get; } = status;
}

public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken token)
    {
        var (status, detail) = exception switch
        {
            ApiException problem => (problem.Status, problem.Message),
            BadHttpRequestException bad => (bad.StatusCode, bad.StatusCode == 413 ? "Het verzoek is te groot om te uploaden." : "De aanvraag of de zoekgegevens kloppen niet."),
            DbUpdateException { InnerException: SqliteException { SqliteErrorCode: 19 } } =>
                (409, "Deze wijziging botst met bestaande gegevens. Ververs de werkplek en probeer het nog eens."),
            _ => (500, "Da’s misgegaan. Controleer de API-log en lokale gegevens en probeer het nog eens.")
        };
        logger.Log(status >= 500 ? LogLevel.Error : LogLevel.Warning, exception, "API request failed with {Status}: {Detail}", status, detail);
        await Results.Problem(statusCode: status, title: status switch
        {
            400 => "Ongeldige aanvraag", 403 => "Alleen lokaal toegankelijk", 404 => "Niet gevonden",
            409 => "Botsing met bestaande gegevens", 413 => "Document te groot", 415 => "Document niet ondersteund",
            _ => "Wijziging mislukt"
        }, detail: detail).ExecuteAsync(context);
        return true;
    }
}

public static class Check
{
    public static void Input(object value)
    {
        var errors = new List<ValidationResult>();
        if (!Validator.TryValidateObject(value, new ValidationContext(value), errors, true))
            throw new ApiException(400, "Een of meer velden zijn niet goed ingevuld. Controleer je invoer en probeer het nog eens.");
    }

    public static T Found<T>(T? value, string name) where T : class =>
        value ?? throw new ApiException(404, $"{name switch
        {
            "Committee" => "De commissie",
            "Member" => "Het lid",
            "Meeting" => "De vergadering",
            "Membership" => "Het lidmaatschap",
            "Agenda item" => "Het agendapunt",
            "Document" => "Het document",
            "Action" => "De actie",
            _ => "De gevraagde informatie"
        }} is niet gevonden.");

    public static void Require(bool condition, string message, int status = 400)
    {
        if (!condition) throw new ApiException(status, message);
    }

    public static DateOnly Date(string value)
    {
        Require(DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            && date != DateOnly.MinValue, "Vul een geldige uiterste datum in.");
        return date;
    }

    public static DateTime Timestamp(string value)
    {
        Require(!string.IsNullOrWhiteSpace(value), "Vul de datum en tijd van de vergadering in.");
        var hasZone = value.EndsWith('Z') || (value.Length >= 6 && (value[^6] == '+' || value[^6] == '-') && value[^3] == ':');
        Require(value.Contains('T') && hasZone
            && DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.None, out _),
            "De datum en tijd van de vergadering zijn niet geldig. Controleer je invoer.");
        var timestamp = DateTimeOffset.Parse(value, CultureInfo.InvariantCulture).UtcDateTime;
        Require(timestamp != DateTime.MinValue, "Vul een geldige datum en tijd voor de vergadering in.");
        return timestamp;
    }
}

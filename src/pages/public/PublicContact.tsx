import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useScholarData } from "@/context/ScholarDataContext";
import { Mail, ExternalLink, BookOpen, Send } from "lucide-react";
import { toast } from "sonner";

export function PublicContact() {
  const { scholarProfile, contactMessages, setContactMessages } = useScholarData();
  const [submitted, setSubmitted] = useState(false);

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Validate fields
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      toast.error("Please fill in all required fields.");
      return;
    }

    // 2. Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    // 3. Build new message object
    // Note for production: Replace this local storage logic with a real backend/database table
    // (e.g. Supabase table, Netlify Forms, Vercel serverless function, or email APIs like Resend/SendGrid).
    const newMsg = {
      id: Date.now().toString(),
      name: name.trim(),
      email: email.trim(),
      affiliation: affiliation.trim(),
      subject: subject.trim(),
      message: message.trim(),
      submittedAt: new Date().toISOString(),
      status: "new",
    };

    setContactMessages([...contactMessages, newMsg]);
    setSubmitted(true);
    toast.success("Message submitted successfully.");

    // Clear form fields
    setName("");
    setEmail("");
    setAffiliation("");
    setSubject("");
    setMessage("");
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-5 lg:px-6 xl:px-8 py-10 box-border">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Contact</h1>
        <p className="text-muted-foreground mt-2">Get in touch for collaborations, inquiries, or media requests</p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        {/* Contact info */}
        <div className="space-y-6">
          <div className="glass-card rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold">Contact Details</h2>

            {scholarProfile.email && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Mail className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <a href={`mailto:${scholarProfile.email}`} className="text-sm font-medium hover:text-primary transition-colors">
                    {scholarProfile.email}
                  </a>
                </div>
              </div>
            )}

            {scholarProfile.linkedin && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-primary"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">LinkedIn</p>
                  <a href={scholarProfile.linkedin} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:text-primary transition-colors flex items-center gap-1">
                    View Profile <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {scholarProfile.googleScholar && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <BookOpen className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Google Scholar</p>
                  <a href={scholarProfile.googleScholar} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:text-primary transition-colors flex items-center gap-1">
                    View Profile <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {scholarProfile.xProfile && (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-primary"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.15z"/></svg>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">X (Twitter)</p>
                  <a href={scholarProfile.xProfile} target="_blank" rel="noopener noreferrer" className="text-sm font-medium hover:text-primary transition-colors flex items-center gap-1">
                    @{scholarProfile.xProfile.split('/').pop()} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="glass-card rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-bold">Affiliation</h2>
            <p className="text-sm font-medium">{scholarProfile.affiliation}</p>
            <p className="text-sm text-muted-foreground">{scholarProfile.designation}</p>
            <p className="text-sm text-muted-foreground">{scholarProfile.country}</p>
          </div>
        </div>

        {/* Contact form */}
        <div className="glass-card rounded-xl p-6">
          {submitted ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-green-100 mx-auto flex items-center justify-center">
                <Send className="h-8 w-8 text-green-600" />
              </div>
              <h3 className="font-bold text-xl">Message Sent!</h3>
              <p className="text-sm text-muted-foreground">Thank you for reaching out. {scholarProfile.fullName || scholarProfile.name} will respond within 3–5 business days.</p>
              <Button variant="outline" className="mt-4" onClick={() => setSubmitted(false)}>
                Send Another Message
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold">Send a Message</h2>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Name *</Label>
                  <Input 
                    placeholder="Your name" 
                    value={name} 
                    onChange={(e) => setName(e.target.value)} 
                    required 
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email *</Label>
                  <Input 
                    type="email" 
                    placeholder="your@email.com" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                    required 
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Affiliation</Label>
                <Input 
                  placeholder="Your institution" 
                  value={affiliation} 
                  onChange={(e) => setAffiliation(e.target.value)} 
                />
              </div>

              <div className="space-y-2">
                <Label>Subject *</Label>
                <Input 
                  placeholder="Collaboration / Inquiry / Media" 
                  value={subject} 
                  onChange={(e) => setSubject(e.target.value)} 
                  required 
                />
              </div>

              <div className="space-y-2">
                <Label>Message *</Label>
                <Textarea 
                  placeholder="Your message..." 
                  rows={5} 
                  value={message} 
                  onChange={(e) => setMessage(e.target.value)} 
                  required 
                />
              </div>

              <Button type="submit" className="w-full gap-2">
                <Send className="h-4 w-4" />
                Send Message
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

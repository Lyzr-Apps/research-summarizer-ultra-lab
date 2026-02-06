'use client'

import { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Loader2, Search, FileText, Mail, CheckCircle, XCircle, Copy, ExternalLink, Tag, Trash2, Download } from 'lucide-react'
import { copyToClipboard } from '@/lib/clipboard'

// TypeScript Interfaces based on actual test response structures
interface PaperDetails {
  title: string
  authors: string[]
  sourceUrl: string
}

interface Summary {
  abstractSummary: string
  keyPoints: string[]
  mainFindings: string[]
  implications: string[]
}

interface Citations {
  apa: string
  mla: string
  chicago: string
}

interface EmailDelivery {
  emailSent: boolean
  recipientEmail: string
  sentAt: string | null
}

interface ResearchSummary {
  id: string
  paperDetails: PaperDetails
  summary: Summary
  citations: Citations
  emailDelivery: EmailDelivery
  tags?: string[]
  createdAt: string
}

type CitationFormat = 'apa' | 'mla' | 'chicago'

type ProcessingStep = 'idle' | 'extracting' | 'analyzing' | 'generating' | 'sending' | 'complete' | 'error'

// Helper function to extract JSON from markdown code blocks
function extractJSONFromMarkdown(text: string): any {
  const jsonMatch = text.match(/```json\s*\n([\s\S]*?)\n```/)
  if (jsonMatch && jsonMatch[1]) {
    return JSON.parse(jsonMatch[1])
  }
  // Try to parse as direct JSON
  return JSON.parse(text)
}

export default function Home() {
  const [paperUrl, setPaperUrl] = useState('')
  const [citationFormat, setCitationFormat] = useState<CitationFormat>('apa')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [tags, setTags] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [currentStep, setCurrentStep] = useState<ProcessingStep>('idle')
  const [summaries, setSummaries] = useState<ResearchSummary[]>([])
  const [selectedSummary, setSelectedSummary] = useState<ResearchSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [isInputCollapsed, setIsInputCollapsed] = useState(false)

  // Load summaries from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('researchSummaries')
    if (saved) {
      try {
        setSummaries(JSON.parse(saved))
      } catch (e) {
        console.error('Failed to load summaries:', e)
      }
    }
  }, [])

  // Save summaries to localStorage whenever they change
  useEffect(() => {
    if (summaries.length > 0) {
      localStorage.setItem('researchSummaries', JSON.stringify(summaries))
    }
  }, [summaries])

  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }

  const isValidUrl = (url: string) => {
    return /^https?:\/\/.+/.test(url) &&
           (url.includes('arxiv.org') || url.includes('scholar.google') || url.includes('jstor.org') || url.includes('doi.org'))
  }

  const handleSummarize = async () => {
    if (!paperUrl.trim()) {
      setError('Please enter a paper URL')
      return
    }

    if (!isValidUrl(paperUrl)) {
      setError('Please enter a valid research paper URL (arXiv, Google Scholar, JSTOR, etc.)')
      return
    }

    if (!recipientEmail.trim()) {
      setError('Please enter a recipient email')
      return
    }

    if (!isValidEmail(recipientEmail)) {
      setError('Please enter a valid email address')
      return
    }

    setIsProcessing(true)
    setError(null)
    setCurrentStep('extracting')

    try {
      // Call Research Coordinator agent with all required information
      const message = `Summarize this research paper URL: ${paperUrl}. Extract content, analyze key findings, generate ${citationFormat.toUpperCase()}/MLA/Chicago citations, and prepare an email summary for ${recipientEmail}`

      const result = await callAIAgent(message, '698581e0f5dba64760ed7ed5')

      if (!result.success) {
        throw new Error(result.error || 'Failed to process research paper')
      }

      // Parse the response - it may be wrapped in markdown
      let parsedData
      try {
        if (result.response.result && typeof result.response.result === 'object') {
          parsedData = result.response.result
        } else if (result.raw_response) {
          parsedData = extractJSONFromMarkdown(result.raw_response)
        } else {
          throw new Error('Invalid response format')
        }
      } catch (parseError) {
        console.error('Parse error:', parseError)
        throw new Error('Failed to parse agent response')
      }

      setCurrentStep('complete')

      // Create new research summary
      const newSummary: ResearchSummary = {
        id: Date.now().toString(),
        paperDetails: parsedData.paperDetails || {
          title: 'Unknown Title',
          authors: [],
          sourceUrl: paperUrl
        },
        summary: parsedData.summary || {
          abstractSummary: '',
          keyPoints: [],
          mainFindings: [],
          implications: []
        },
        citations: parsedData.citations || {
          apa: '',
          mla: '',
          chicago: ''
        },
        emailDelivery: parsedData.emailDelivery || {
          emailSent: false,
          recipientEmail: recipientEmail,
          sentAt: null
        },
        tags: tags.trim() ? tags.split(',').map(t => t.trim()) : [],
        createdAt: new Date().toISOString()
      }

      setSummaries(prev => [newSummary, ...prev])
      setSelectedSummary(newSummary)
      setIsInputCollapsed(true)

      // Reset form
      setPaperUrl('')
      setRecipientEmail('')
      setTags('')
      setCitationFormat('apa')

    } catch (err) {
      setCurrentStep('error')
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsProcessing(false)
      setTimeout(() => {
        if (currentStep !== 'error') {
          setCurrentStep('idle')
        }
      }, 2000)
    }
  }

  const handleDeleteSummary = (id: string) => {
    setSummaries(prev => prev.filter(s => s.id !== id))
    if (selectedSummary?.id === id) {
      setSelectedSummary(null)
    }
  }

  const filteredSummaries = summaries.filter(s =>
    searchQuery.trim() === '' ||
    s.paperDetails.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.paperDetails.authors.some(a => a.toLowerCase().includes(searchQuery.toLowerCase())) ||
    s.tags?.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
  )

  const getStepStatus = (step: ProcessingStep) => {
    const steps: ProcessingStep[] = ['extracting', 'analyzing', 'generating', 'sending']
    const currentIndex = steps.indexOf(currentStep)
    const stepIndex = steps.indexOf(step)

    if (currentStep === 'error') return 'error'
    if (currentStep === 'complete' || stepIndex < currentIndex) return 'complete'
    if (stepIndex === currentIndex) return 'active'
    return 'pending'
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-[#1a365d] text-white p-6 shadow-lg">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileText className="w-8 h-8" />
            <h1 className="text-2xl font-bold">Academic Research Summarizer</h1>
          </div>
          <Button
            onClick={() => setIsInputCollapsed(false)}
            className="bg-[#f6ad55] hover:bg-[#ed8936] text-white"
          >
            + New Research
          </Button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-6 flex gap-6">
        {/* Main Content */}
        <div className="flex-1">
          {/* Input Panel */}
          {!isInputCollapsed && (
            <Card className="mb-6 rounded-xl border-2 border-gray-200">
              <CardHeader>
                <CardTitle className="text-[#1a365d]">Summarize Research Paper</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* URL Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Paper URL
                  </label>
                  <Input
                    type="url"
                    placeholder="Paste paper URL (arXiv, Google Scholar, JSTOR...)"
                    value={paperUrl}
                    onChange={(e) => setPaperUrl(e.target.value)}
                    className="w-full"
                  />
                </div>

                {/* Citation Format */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Citation Format
                  </label>
                  <div className="flex gap-4">
                    {(['apa', 'mla', 'chicago'] as CitationFormat[]).map(format => (
                      <label key={format} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="citation"
                          value={format}
                          checked={citationFormat === format}
                          onChange={(e) => setCitationFormat(e.target.value as CitationFormat)}
                          className="w-4 h-4 text-[#f6ad55] focus:ring-[#f6ad55]"
                        />
                        <span className="text-sm uppercase">{format}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Email Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Recipient Email
                  </label>
                  <Input
                    type="email"
                    placeholder="student@university.edu"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full"
                  />
                </div>

                {/* Tags Input */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Tags (optional)
                  </label>
                  <Input
                    type="text"
                    placeholder="machine learning, NLP, transformers"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full"
                  />
                </div>

                {/* Error Message */}
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2">
                    <XCircle className="w-5 h-5" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Submit Button */}
                <Button
                  onClick={handleSummarize}
                  disabled={isProcessing}
                  className="w-full bg-[#f6ad55] hover:bg-[#ed8936] text-white py-6 text-lg"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    'Summarize & Send'
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Processing Steps */}
          {isProcessing && (
            <Card className="mb-6 rounded-xl">
              <CardContent className="pt-6">
                <div className="flex justify-between items-center">
                  {[
                    { step: 'extracting' as ProcessingStep, label: 'Extracting', icon: FileText },
                    { step: 'analyzing' as ProcessingStep, label: 'Analyzing', icon: Search },
                    { step: 'generating' as ProcessingStep, label: 'Generating', icon: FileText },
                    { step: 'sending' as ProcessingStep, label: 'Sending', icon: Mail }
                  ].map(({ step, label, icon: Icon }) => {
                    const status = getStepStatus(step)
                    return (
                      <div key={step} className="flex flex-col items-center gap-2">
                        <div className={`
                          w-12 h-12 rounded-full flex items-center justify-center
                          ${status === 'complete' ? 'bg-green-100 text-green-600' : ''}
                          ${status === 'active' ? 'bg-[#f6ad55] text-white' : ''}
                          ${status === 'pending' ? 'bg-gray-100 text-gray-400' : ''}
                          ${status === 'error' ? 'bg-red-100 text-red-600' : ''}
                        `}>
                          {status === 'active' ? (
                            <Loader2 className="w-6 h-6 animate-spin" />
                          ) : status === 'complete' ? (
                            <CheckCircle className="w-6 h-6" />
                          ) : status === 'error' ? (
                            <XCircle className="w-6 h-6" />
                          ) : (
                            <Icon className="w-6 h-6" />
                          )}
                        </div>
                        <span className={`text-sm font-medium ${
                          status === 'active' ? 'text-[#1a365d]' : 'text-gray-500'
                        }`}>
                          {label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Latest Summary Preview */}
          {summaries.length > 0 && !selectedSummary && (
            <Card className="mb-6 rounded-xl hover:shadow-lg transition-shadow cursor-pointer border-2 border-gray-200">
              <CardHeader>
                <CardTitle className="text-[#1a365d]">Latest Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div onClick={() => setSelectedSummary(summaries[0])}>
                  <h3 className="text-lg font-semibold text-[#1a365d] mb-2">
                    {summaries[0].paperDetails.title}
                  </h3>
                  <p className="text-sm text-gray-600 mb-2">
                    {summaries[0].paperDetails.authors.join(', ')}
                  </p>
                  <p className="text-gray-700 line-clamp-3">
                    {summaries[0].summary.abstractSummary}
                  </p>
                  <div className="mt-4 flex gap-2 flex-wrap">
                    {summaries[0].tags?.map(tag => (
                      <span key={tag} className="bg-[#f6ad55] bg-opacity-20 text-[#1a365d] px-3 py-1 rounded-full text-sm">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <Button className="mt-4 bg-[#1a365d] hover:bg-[#2d3748] text-white">
                    View Full Summary
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Summary Detail Modal */}
          {selectedSummary && (
            <Card className="mb-6 rounded-xl border-2 border-[#f6ad55]">
              <CardHeader className="bg-[#1a365d] text-white rounded-t-xl">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-xl mb-2">{selectedSummary.paperDetails.title}</CardTitle>
                    <p className="text-sm opacity-90">{selectedSummary.paperDetails.authors.join(', ')}</p>
                    <a
                      href={selectedSummary.paperDetails.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#f6ad55] hover:underline text-sm flex items-center gap-1 mt-2"
                    >
                      View Source <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <Button
                    onClick={() => setSelectedSummary(null)}
                    variant="ghost"
                    className="text-white hover:bg-white hover:bg-opacity-20"
                  >
                    <XCircle className="w-5 h-5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-6 space-y-6">
                {/* Abstract */}
                <div>
                  <h4 className="text-lg font-semibold text-[#1a365d] mb-2">Abstract Summary</h4>
                  <p className="text-gray-700">{selectedSummary.summary.abstractSummary}</p>
                </div>

                {/* Key Points */}
                <div>
                  <h4 className="text-lg font-semibold text-[#1a365d] mb-2">Key Points</h4>
                  <ol className="list-decimal list-inside space-y-2">
                    {selectedSummary.summary.keyPoints.map((point, idx) => (
                      <li key={idx} className="text-gray-700">{point}</li>
                    ))}
                  </ol>
                </div>

                {/* Main Findings */}
                <div>
                  <h4 className="text-lg font-semibold text-[#1a365d] mb-2">Main Findings</h4>
                  <div className="space-y-2">
                    {selectedSummary.summary.mainFindings.map((finding, idx) => (
                      <p key={idx} className="text-gray-700">{finding}</p>
                    ))}
                  </div>
                </div>

                {/* Implications */}
                {selectedSummary.summary.implications && selectedSummary.summary.implications.length > 0 && (
                  <div>
                    <h4 className="text-lg font-semibold text-[#1a365d] mb-2">Practical Implications</h4>
                    <div className="space-y-2">
                      {selectedSummary.summary.implications.map((implication, idx) => (
                        <p key={idx} className="text-gray-700">{implication}</p>
                      ))}
                    </div>
                  </div>
                )}

                {/* Citations */}
                <div>
                  <h4 className="text-lg font-semibold text-[#1a365d] mb-3">Citations</h4>
                  <div className="space-y-3">
                    {(['apa', 'mla', 'chicago'] as CitationFormat[]).map(format => (
                      <div key={format} className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <div className="flex justify-between items-start mb-2">
                          <span className="text-sm font-semibold text-[#1a365d] uppercase">{format}</span>
                          <Button
                            onClick={() => copyToClipboard(selectedSummary.citations[format])}
                            variant="ghost"
                            size="sm"
                            className="h-8 text-[#f6ad55] hover:text-[#ed8936]"
                          >
                            <Copy className="w-4 h-4 mr-1" />
                            Copy
                          </Button>
                        </div>
                        <p className="font-mono text-sm text-gray-700">{selectedSummary.citations[format]}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Email Status */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Mail className="w-5 h-5 text-blue-600" />
                    <span className="font-semibold text-blue-900">Email Delivery</span>
                  </div>
                  <p className="text-sm text-blue-700">
                    Recipient: {selectedSummary.emailDelivery.recipientEmail}
                  </p>
                  <p className="text-sm text-blue-700">
                    Status: {selectedSummary.emailDelivery.emailSent ? 'Sent' : 'Pending'}
                  </p>
                </div>

                {/* Tags */}
                {selectedSummary.tags && selectedSummary.tags.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {selectedSummary.tags.map(tag => (
                      <span key={tag} className="bg-[#f6ad55] bg-opacity-20 text-[#1a365d] px-3 py-1 rounded-full text-sm flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex gap-3 pt-4 border-t border-gray-200">
                  <Button
                    variant="outline"
                    className="flex-1 border-[#1a365d] text-[#1a365d] hover:bg-[#1a365d] hover:text-white"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download PDF
                  </Button>
                  <Button
                    onClick={() => handleDeleteSummary(selectedSummary.id)}
                    variant="outline"
                    className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Research Library Sidebar */}
        <div className="w-80">
          <Card className="rounded-xl sticky top-6">
            <CardHeader className="bg-[#1a365d] text-white rounded-t-xl">
              <CardTitle>Research Library</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {/* Search */}
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type="text"
                    placeholder="Search summaries..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {/* Summary List */}
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {filteredSummaries.length === 0 ? (
                  <p className="text-gray-500 text-sm text-center py-8">
                    {summaries.length === 0 ? 'No summaries yet' : 'No matching summaries'}
                  </p>
                ) : (
                  filteredSummaries.map(summary => (
                    <div
                      key={summary.id}
                      onClick={() => setSelectedSummary(summary)}
                      className={`
                        p-3 rounded-lg cursor-pointer transition-all border
                        ${selectedSummary?.id === summary.id
                          ? 'bg-[#f6ad55] bg-opacity-20 border-[#f6ad55]'
                          : 'bg-white border-gray-200 hover:shadow-md'
                        }
                      `}
                    >
                      <h5 className="font-semibold text-sm text-[#1a365d] mb-1 line-clamp-2">
                        {summary.paperDetails.title}
                      </h5>
                      <p className="text-xs text-gray-600 line-clamp-1 mb-2">
                        {summary.paperDetails.authors.join(', ')}
                      </p>
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>{new Date(summary.createdAt).toLocaleDateString()}</span>
                        {summary.emailDelivery.emailSent && (
                          <CheckCircle className="w-3 h-3 text-green-600" />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
